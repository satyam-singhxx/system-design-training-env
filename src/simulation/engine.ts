import {
  COMPONENT_SPECS,
  type ComponentKind,
  type NodeMetrics,
  type SimConfig,
  type SimEdge,
  type SimMetrics,
  type SimNode,
  type SimPathMetric,
  type SimState,
  type SimTickResult,
} from './types';

export function getNodeReplicas(node: SimNode): number {
  if (!COMPONENT_SPECS[node.kind].scalable) return 1;
  const r = node.replicas;
  if (r === undefined || !Number.isFinite(r) || r < 1) return 1;
  return Math.floor(r);
}

export function getPerInstanceCapacity(node: SimNode): number {
  if (node.capacityOverride !== undefined && Number.isFinite(node.capacityOverride) && node.capacityOverride > 0) {
    return node.capacityOverride;
  }
  return COMPONENT_SPECS[node.kind].capacityRps;
}

export function getEffectiveCapacity(node: SimNode): number {
  const perInst = getPerInstanceCapacity(node);
  if (!Number.isFinite(perInst)) return perInst;
  return perInst * getNodeReplicas(node);
}

export function getEffectiveBaseLatency(node: SimNode): number {
  const base =
    node.baseLatencyOverride !== undefined && Number.isFinite(node.baseLatencyOverride) && node.baseLatencyOverride >= 0
      ? node.baseLatencyOverride
      : COMPONENT_SPECS[node.kind].baseLatencyMs;
  return base * Math.max(1, node.slowFactor);
}

export function getNodeMonthlyCost(node: SimNode): number {
  const perInst =
    node.costOverride !== undefined && Number.isFinite(node.costOverride) && node.costOverride >= 0
      ? node.costOverride
      : COMPONENT_SPECS[node.kind].monthlyCost;
  return perInst * getNodeReplicas(node);
}

/**
 * Teaching-approximation stage latency formula from SIMULATION_SPEC.md:
 *   stageLatencyMs = base / (1 - min(utilisation, 0.95))
 */
export function computeStageLatencyMs(baseLatencyMs: number, utilisation: number): number {
  const capped = Math.min(Math.max(0, utilisation), 0.95);
  return baseLatencyMs / (1 - capped);
}

/**
 * Mission 4 replica lag formula from SIMULATION_SPEC.md:
 *   replicaLagSec = 0.1 / (1 - min(utilisation, 0.95))
 */
export function computeReplicaLagSec(utilisation: number, syncReplication: boolean): number {
  if (syncReplication) return 0;
  const capped = Math.min(Math.max(0, utilisation), 0.95);
  return 0.1 / (1 - capped);
}

function buildAdjacency(nodes: SimNode[], edges: SimEdge[]): Map<string, string[]> {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const adj = new Map<string, string[]>();
  for (const n of nodes) {
    adj.set(n.id, []);
  }
  for (const e of edges) {
    if (e.disabled) continue;
    if (!nodeMap.has(e.source) || !nodeMap.has(e.target)) continue;
    adj.get(e.source)!.push(e.target);
  }
  // Keep deterministic traversal order
  for (const list of adj.values()) {
    list.sort();
  }
  return adj;
}

/**
 * Returns all healthy nodes reachable from `startIds` via active edges,
 * traversing only through healthy nodes.
 */
function computeReachable(
  startIds: string[],
  nodeMap: Map<string, SimNode>,
  adj: Map<string, string[]>
): Set<string> {
  const visited = new Set<string>();
  const queue: string[] = [];
  for (const id of startIds) {
    const n = nodeMap.get(id);
    if (n && n.status === 'healthy' && !visited.has(id)) {
      visited.add(id);
      queue.push(id);
    }
  }
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const nextId of adj.get(cur) ?? []) {
      const next = nodeMap.get(nextId);
      if (next && next.status === 'healthy' && !visited.has(nextId)) {
        visited.add(nextId);
        queue.push(nextId);
      }
    }
  }
  return visited;
}

function directNeighborsOfKind(
  fromIds: string[],
  kind: ComponentKind,
  nodeMap: Map<string, SimNode>,
  adj: Map<string, string[]>
): SimNode[] {
  const seen = new Set<string>();
  const out: SimNode[] = [];
  for (const id of fromIds) {
    for (const nxt of adj.get(id) ?? []) {
      if (seen.has(nxt)) continue;
      const n = nodeMap.get(nxt);
      if (n && n.status === 'healthy' && n.kind === kind) {
        seen.add(nxt);
        out.push(n);
      }
    }
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

function applyPoolLoad(
  pool: SimNode[],
  offeredTotal: number,
  perNode: Record<string, NodeMetrics>
): { acceptedTotal: number; rejectedTotal: number; avgStageLatencyMs: number } {
  if (pool.length === 0 || offeredTotal <= 0) {
    return { acceptedTotal: 0, rejectedTotal: offeredTotal > 0 ? offeredTotal : 0, avgStageLatencyMs: 0 };
  }
  const share = offeredTotal / pool.length;
  let acceptedTotal = 0;
  let rejectedTotal = 0;
  let weightedLat = 0;
  for (const node of pool) {
    const m = perNode[node.id]!;
    const prevOffered = m.offeredRps;
    const prevAccepted = m.acceptedRps;
    const nextOffered = prevOffered + share;
    const cap = m.effectiveCapacity;
    const totalAcceptedForNode = Number.isFinite(cap) ? Math.min(nextOffered, cap) : nextOffered;
    const deltaAccepted = Math.max(0, totalAcceptedForNode - prevAccepted);
    const deltaRejected = Math.max(0, share - deltaAccepted);

    m.offeredRps = nextOffered;
    m.acceptedRps = totalAcceptedForNode;
    m.rejectedRps = Math.max(0, nextOffered - totalAcceptedForNode);
    m.utilisation = Number.isFinite(cap) && cap > 0 ? nextOffered / cap : 0;
    m.stageLatencyMs = computeStageLatencyMs(m.effectiveBaseMs, m.utilisation);
    m.connected = true;

    acceptedTotal += deltaAccepted;
    rejectedTotal += deltaRejected;
    weightedLat += deltaAccepted * m.stageLatencyMs;
  }
  return {
    acceptedTotal,
    rejectedTotal,
    avgStageLatencyMs: acceptedTotal > 0 ? weightedLat / acceptedTotal : 0,
  };
}

function nameBottleneck(
  nodes: SimNode[],
  perNode: Record<string, NodeMetrics>,
  failoverRemaining: number | null,
  bypassedAppCount: number,
  queueBacklog: number,
  totalOffered: number,
  totalError: number
): string {
  if (totalOffered <= 0) {
    return 'Idle — traffic is 0 req/s.';
  }
  if (failoverRemaining !== null) {
    return `Primary DB is down — promoting a healthy replica in ${failoverRemaining.toFixed(1)} s.`;
  }
  const activeFinite = nodes
    .filter((n) => n.status === 'healthy' && Number.isFinite(perNode[n.id]!.effectiveCapacity))
    .map((n) => ({ node: n, metric: perNode[n.id]! }));

  const worstReject = activeFinite
    .filter((x) => x.metric.rejectedRps > 0.5)
    .sort((a, b) => b.metric.rejectedRps - a.metric.rejectedRps)[0];

  if (worstReject) {
    const pct = Math.round(worstReject.metric.utilisation * 100);
    return `${worstReject.node.label} saturated (${pct}%) — rejecting ${Math.round(
      worstReject.metric.rejectedRps
    ).toLocaleString()} req/s.`;
  }

  if (totalError > 0.5) {
    const anyClient = nodes.some((n) => n.kind === 'client' && n.status === 'healthy');
    if (!anyClient) return 'No healthy Client node to generate traffic.';
    return `Unrouted traffic — ${Math.round(totalError).toLocaleString()} req/s dropped because a required tier is missing, dead, or disconnected.`;
  }

  if (bypassedAppCount > 0) {
    return `No Load Balancer connected — ${bypassedAppCount} App server${
      bypassedAppCount === 1 ? ' is' : 's are'
    } idle while 1 takes all traffic.`;
  }

  if (queueBacklog > 1) {
    return `Queue backlog building (${Math.round(queueBacklog).toLocaleString()} writes waiting) — workers/primary drain slower than arrival.`;
  }

  const busiest = activeFinite
    .filter((x) => x.metric.connected && x.metric.offeredRps > 0)
    .sort((a, b) => b.metric.utilisation - a.metric.utilisation)[0];

  if (!busiest) return 'No active components connected to Client.';
  const pct = Math.round(busiest.metric.utilisation * 100);
  if (busiest.metric.utilisation >= 0.85) {
    return `${busiest.node.label} running hot at ${pct}% utilisation — latency climbing sharply.`;
  }
  return `Healthy — busiest component is ${busiest.node.label} at ${pct}% utilisation.`;
}

/**
 * Kills a healthy primary node and records acknowledged writes lost inside
 * the async replication lag window (0 when syncReplication is ON or queued).
 */
export function crashPrimary(
  prev: SimState,
  nodeId: string,
  prevMetrics: SimMetrics,
  config: SimConfig
): SimState {
  const target = prev.nodes.find((n) => n.id === nodeId);
  if (!target || target.status === 'dead') return prev;

  const hasQueue = prev.nodes.some((n) => n.kind === 'queue' && n.status === 'healthy');
  const hasHealthyReplica = prev.nodes.some((n) => n.kind === 'replica' && n.status === 'healthy');
  const writeRps = prevMetrics.paths
    .filter((p) => p.label.startsWith('Write'))
    .reduce((sum, p) => sum + p.acceptedRps, 0);

  let extraLost = 0;
  if (
    target.kind === 'primary' &&
    !config.syncReplication &&
    !hasQueue &&
    hasHealthyReplica &&
    writeRps > 0
  ) {
    extraLost = Math.max(1, Math.round(writeRps * prevMetrics.replicaLagSec));
  }

  return {
    ...prev,
    lostWriteCount: prev.lostWriteCount + extraLost,
    nodes: prev.nodes.map((n) => (n.id === nodeId ? { ...n, status: 'dead' } : n)),
  };
}

/**
 * Pure, deterministic fixed-timestep simulation step.
 * Never mutates the input state. Zero DOM/React dependencies.
 */
export function stepSimulation(prev: SimState, config: SimConfig): SimTickResult {
  const dt = Math.max(0.01, config.dtSec);
  const nextTime = Number((prev.simTimeSec + dt).toFixed(4));

  // Shallow clone nodes so promotion is immutable
  let nodes = prev.nodes.map((n) => ({ ...n }));
  let primaryDownSinceSec = prev.primaryDownSinceSec;
  let promotedNodeId = prev.promotedNodeId;

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const adj = buildAdjacency(nodes, prev.edges);

  // Initialize per-node metrics
  const perNode: Record<string, NodeMetrics> = {};
  for (const n of nodes) {
    const cap = getEffectiveCapacity(n);
    const base = getEffectiveBaseLatency(n);
    perNode[n.id] = {
      nodeId: n.id,
      kind: n.kind,
      offeredRps: 0,
      acceptedRps: 0,
      rejectedRps: 0,
      utilisation: 0,
      stageLatencyMs: n.status === 'healthy' ? base : 0,
      effectiveCapacity: cap,
      effectiveBaseMs: base,
      replicas: getNodeReplicas(n),
      connected: false,
    };
  }

  const monthlyCost = nodes.reduce((sum, n) => sum + getNodeMonthlyCost(n), 0);
  const healthyClients = nodes.filter((n) => n.kind === 'client' && n.status === 'healthy');
  const totalOffered = Math.max(0, config.trafficRps * Math.max(0, config.spikeMultiplier));

  const readRatio = Math.min(1, Math.max(0, config.readRatio));
  const readsOffered = totalOffered * readRatio;
  const staticReads = readsOffered * config.staticReadFraction;
  const dynamicReads = readsOffered * (1 - config.staticReadFraction);
  const writesOffered = totalOffered * (1 - readRatio);

  if (healthyClients.length === 0 || totalOffered === 0) {
    return {
      state: {
        ...prev,
        simTimeSec: nextTime,
        nodes,
      },
      metrics: {
        totalOfferedRps: totalOffered,
        totalAcceptedRps: 0,
        totalErrorRps: healthyClients.length === 0 ? totalOffered : 0,
        errorRate: healthyClients.length === 0 && totalOffered > 0 ? 1 : 0,
        avgLatencyMs: 0,
        monthlyCost,
        queueBacklog: prev.queueBacklog,
        replicaLagSec: 0,
        lostWritesTotal: prev.lostWriteCount,
        primaryFailoverRemainingSec: null,
        activeAppCount: 0,
        totalHealthyAppCount: nodes.filter((n) => n.kind === 'app' && n.status === 'healthy').length,
        bypassedAppCount: 0,
        bottleneck: nameBottleneck(
          nodes,
          perNode,
          null,
          0,
          prev.queueBacklog,
          totalOffered,
          healthyClients.length === 0 ? totalOffered : 0
        ),
        perNode,
        paths: [],
      },
    };
  }

  // Mark client nodes active
  applyPoolLoad(healthyClients, totalOffered, perNode);

  // Ingress: if client connects to DNS, traverse through healthy DNS; otherwise directly from client.
  const dnsNeighbors = directNeighborsOfKind(
    healthyClients.map((c) => c.id),
    'dns',
    nodeMap,
    adj
  );
  const clientConnectsToAnyDns = prev.edges.some(
    (e) =>
      !e.disabled &&
      healthyClients.some((c) => c.id === e.source) &&
      nodeMap.get(e.target)?.kind === 'dns'
  );

  let ingressIds: string[];
  if (clientConnectsToAnyDns) {
    if (dnsNeighbors.length > 0) {
      applyPoolLoad(dnsNeighbors, totalOffered, perNode);
      // Combine direct client links (e.g., client -> CDN) + DNS links
      ingressIds = [...healthyClients.map((c) => c.id), ...dnsNeighbors.map((d) => d.id)];
    } else {
      // Client only points at dead DNS -> total failure
      ingressIds = [];
    }
  } else {
    ingressIds = healthyClients.map((c) => c.id);
  }

  const reachableFromIngress = computeReachable(ingressIds, nodeMap, adj);
  const paths: SimPathMetric[] = [];
  let totalErrors = 0;

  // Optional edge security / gateway layers (WAF -> API Gateway)
  const reachableWaf = nodes.filter(
    (n) => n.kind === 'waf' && n.status === 'healthy' && reachableFromIngress.has(n.id)
  );
  let wafPassRatio = 1;
  let wafLatMs = 0;
  let postEdgeIds = ingressIds;
  if (reachableWaf.length > 0) {
    const wafRes = applyPoolLoad(reachableWaf, totalOffered, perNode);
    totalErrors += wafRes.rejectedTotal;
    wafPassRatio = totalOffered > 0 ? wafRes.acceptedTotal / totalOffered : 0;
    wafLatMs = wafRes.avgStageLatencyMs;
    postEdgeIds = reachableWaf.map((w) => w.id);
  }
  const reachableAfterWaf = computeReachable(postEdgeIds, nodeMap, adj);

  const reachableGateway = nodes.filter(
    (n) => n.kind === 'gateway' && n.status === 'healthy' && reachableAfterWaf.has(n.id)
  );
  let gwPassRatio = 1;
  let gwLatMs = 0;
  if (reachableGateway.length > 0) {
    const dynAndStaticViaGw = (dynamicReads + writesOffered) * wafPassRatio;
    const gwRes = applyPoolLoad(reachableGateway, dynAndStaticViaGw, perNode);
    totalErrors += gwRes.rejectedTotal;
    gwPassRatio = dynAndStaticViaGw > 0 ? gwRes.acceptedTotal / dynAndStaticViaGw : 0;
    gwLatMs = gwRes.avgStageLatencyMs;
  }

  const reachableCdn = nodes.filter(
    (n) => n.kind === 'cdn' && n.status === 'healthy' && reachableFromIngress.has(n.id)
  );
  const reachableObjectStorage = nodes.filter(
    (n) => n.kind === 'object_storage' && n.status === 'healthy' && reachableFromIngress.has(n.id)
  );
  const reachableIngressCtrls = nodes.filter(
    (n) =>
      (n.kind === 'lb' || n.kind === 'ingress') &&
      n.status === 'healthy' &&
      reachableAfterWaf.has(n.id)
  );
  const reachableLb = reachableIngressCtrls;

  // Track primary failover timer (10 s after primary dies, promote a connected healthy replica)
  const healthyConnectedPrimaries = nodes.filter(
    (n) => n.kind === 'primary' && n.status === 'healthy' && reachableFromIngress.has(n.id)
  );
  const hasAnyPrimaryNode = nodes.some((n) => n.kind === 'primary');
  const promotableReplicas = nodes
    .filter((n) => n.kind === 'replica' && n.status === 'healthy' && reachableFromIngress.has(n.id))
    .sort((a, b) => a.id.localeCompare(b.id));

  let failoverRemainingSec: number | null = null;
  if (healthyConnectedPrimaries.length > 0) {
    primaryDownSinceSec = null;
  } else if (hasAnyPrimaryNode && promotableReplicas.length > 0) {
    if (primaryDownSinceSec === null) {
      primaryDownSinceSec = nextTime;
    }
    const elapsed = nextTime - primaryDownSinceSec;
    if (elapsed >= config.failoverDelaySec - 1e-9) {
      const chosen = promotableReplicas[0]!;
      nodes = nodes.map((n) =>
        n.id === chosen.id
          ? { ...n, kind: 'primary', label: `${n.label} (Promoted)`, promotedFromReplica: true }
          : n
      );
      nodeMap.set(chosen.id, nodes.find((n) => n.id === chosen.id)!);
      perNode[chosen.id]!.kind = 'primary';
      primaryDownSinceSec = null;
      promotedNodeId = chosen.id;
      failoverRemainingSec = null;
    } else {
      failoverRemainingSec = Math.max(0, config.failoverDelaySec - elapsed);
    }
  } else {
    primaryDownSinceSec = null;
  }

  // 1. Static reads (30% of reads) -> CDN (optional S3 origin) or S3 directly, else App
  const edgeStaticReads = staticReads * wafPassRatio;
  let staticViaApp = 0;
  if (reachableCdn.length > 0) {
    const res = applyPoolLoad(reachableCdn, edgeStaticReads, perNode);
    totalErrors += res.rejectedTotal;
    if (reachableObjectStorage.length > 0 && res.acceptedTotal > 0) {
      // 20% cache miss origin fetch from CDN to Object Storage (S3)
      const originFetch = res.acceptedTotal * 0.2;
      const originRes = applyPoolLoad(reachableObjectStorage, originFetch, perNode);
      totalErrors += originRes.rejectedTotal;
      const hitReads = res.acceptedTotal - originFetch;
      if (hitReads > 0) {
        paths.push({
          label: 'Static (CDN)',
          acceptedRps: hitReads,
          latencyMs: wafLatMs + res.avgStageLatencyMs,
        });
      }
      if (originRes.acceptedTotal > 0) {
        paths.push({
          label: 'Static (CDN → S3)',
          acceptedRps: originRes.acceptedTotal,
          latencyMs: wafLatMs + res.avgStageLatencyMs + originRes.avgStageLatencyMs,
        });
      }
    } else if (res.acceptedTotal > 0) {
      paths.push({
        label: 'Static (CDN)',
        acceptedRps: res.acceptedTotal,
        latencyMs: wafLatMs + res.avgStageLatencyMs,
      });
    }
  } else if (reachableObjectStorage.length > 0) {
    const s3Res = applyPoolLoad(reachableObjectStorage, edgeStaticReads, perNode);
    totalErrors += s3Res.rejectedTotal;
    if (s3Res.acceptedTotal > 0) {
      paths.push({
        label: 'Static (S3)',
        acceptedRps: s3Res.acceptedTotal,
        latencyMs: wafLatMs + s3Res.avgStageLatencyMs,
      });
    }
  } else {
    staticViaApp = edgeStaticReads;
  }

  // 2. LB / K8s Ingress -> Compute pool (App Server + Docker Container + K8s Pod)
  const isComputeKind = (k: ComponentKind): boolean =>
    k === 'app' || k === 'container' || k === 'pod';
  const appOffered = (dynamicReads + writesOffered) * wafPassRatio * gwPassRatio + staticViaApp;
  let lbPassRatio = 1;
  let lbLatMs = wafLatMs + gwLatMs;
  let candidateApps: SimNode[] = [];

  if (reachableLb.length > 0) {
    const lbRes = applyPoolLoad(reachableLb, appOffered, perNode);
    totalErrors += lbRes.rejectedTotal;
    lbPassRatio = appOffered > 0 ? lbRes.acceptedTotal / appOffered : 0;
    lbLatMs = wafLatMs + gwLatMs + lbRes.avgStageLatencyMs;
    const reachFromLb = computeReachable(
      reachableLb.map((l) => l.id),
      nodeMap,
      adj
    );
    candidateApps = nodes
      .filter((n) => isComputeKind(n.kind) && n.status === 'healthy' && reachFromLb.has(n.id))
      .sort((a, b) => a.id.localeCompare(b.id));
  } else {
    // No LB / K8s Ingress: only ONE compute instance receives traffic
    const directApps = nodes
      .filter((n) => isComputeKind(n.kind) && n.status === 'healthy' && reachableAfterWaf.has(n.id))
      .sort((a, b) => a.id.localeCompare(b.id));
    candidateApps = directApps.length > 0 ? [directApps[0]!] : [];
  }

  const allHealthyReachableApps = nodes.filter(
    (n) => isComputeKind(n.kind) && n.status === 'healthy' && reachableAfterWaf.has(n.id)
  );
  const bypassedAppCount =
    reachableLb.length === 0 && allHealthyReachableApps.length > 1
      ? allHealthyReachableApps.length - 1
      : 0;

  const offeredToApp = appOffered * lbPassRatio;
  const appRes = applyPoolLoad(candidateApps, offeredToApp, perNode);
  totalErrors += appRes.rejectedTotal;
  const appPassRatio = offeredToApp > 0 ? appRes.acceptedTotal / offeredToApp : 0;
  const appLatMs = appRes.avgStageLatencyMs;

  if (staticViaApp > 0) {
    const staticAccepted = staticViaApp * lbPassRatio * appPassRatio;
    if (staticAccepted > 0) {
      paths.push({
        label: 'Static (App)',
        acceptedRps: staticAccepted,
        latencyMs: lbLatMs + appLatMs,
      });
    }
  }

  // Downstream pools reachable from active app nodes
  const appReach = computeReachable(
    candidateApps.map((a) => a.id),
    nodeMap,
    adj
  );
  const activeCaches = nodes.filter((n) => n.kind === 'cache' && n.status === 'healthy' && appReach.has(n.id));
  const activePrimaries = nodes.filter((n) => n.kind === 'primary' && n.status === 'healthy' && appReach.has(n.id));
  const activeReplicas = nodes.filter((n) => n.kind === 'replica' && n.status === 'healthy' && appReach.has(n.id));
  const activeQueues = nodes.filter((n) => n.kind === 'queue' && n.status === 'healthy' && appReach.has(n.id));
  const queueReach = computeReachable(
    activeQueues.map((q) => q.id),
    nodeMap,
    adj
  );
  const activeWorkers = nodes.filter((n) => n.kind === 'worker' && n.status === 'healthy' && queueReach.has(n.id));

  // 3. Dynamic reads -> Cache (80% hit) -> Misses split evenly across primary + replicas
  const dynAtApp = dynamicReads * wafPassRatio * gwPassRatio * lbPassRatio * appPassRatio;
  let dbReadMisses = 0;
  let cacheLatMs = 0;

  if (activeCaches.length > 0 && dynAtApp > 0) {
    const cRes = applyPoolLoad(activeCaches, dynAtApp, perNode);
    totalErrors += cRes.rejectedTotal;
    cacheLatMs = cRes.avgStageLatencyMs;
    const rawMisses = cRes.acceptedTotal * (1 - config.cacheHitRate);
    // Mission 3 toggle: request coalescing cuts DB misses by 80%
    const coalescedMisses = config.requestCoalescing ? rawMisses * 0.2 : rawMisses;
    const hits = cRes.acceptedTotal - coalescedMisses;
    dbReadMisses = coalescedMisses;
    if (hits > 0) {
      paths.push({
        label: 'Dynamic Read (Cache Hit)',
        acceptedRps: hits,
        latencyMs: lbLatMs + appLatMs + cacheLatMs,
      });
    }
  } else {
    dbReadMisses = dynAtApp;
  }

  const dbReadPool = [...activePrimaries, ...activeReplicas];
  if (dbReadMisses > 0) {
    if (dbReadPool.length > 0) {
      const dbReadRes = applyPoolLoad(dbReadPool, dbReadMisses, perNode);
      totalErrors += dbReadRes.rejectedTotal;
      if (dbReadRes.acceptedTotal > 0) {
        paths.push({
          label: activeCaches.length > 0 ? 'Dynamic Read (Cache Miss → DB)' : 'Dynamic Read (DB)',
          acceptedRps: dbReadRes.acceptedTotal,
          latencyMs: lbLatMs + appLatMs + cacheLatMs + dbReadRes.avgStageLatencyMs,
        });
      }
    } else {
      totalErrors += dbReadMisses;
    }
  }

  // 4. Writes skip cache
  const writesAtApp = writesOffered * wafPassRatio * gwPassRatio * lbPassRatio * appPassRatio;
  const syncPenaltyMs = config.syncReplication ? 10 : 0;
  let nextQueueBacklog = prev.queueBacklog;
  let nextLostWriteCount = prev.lostWriteCount;

  // Detect primary transition from healthy -> dead (async replication loses in-flight lag window)
  const hadHealthyPrimary = prev.nodes.some((n) => n.kind === 'primary' && n.status === 'healthy');
  const hasHealthyPrimaryNow = activePrimaries.length > 0;
  const hasReplicaForLag = activeReplicas.length > 0 || promotableReplicas.length > 0;

  if (activeQueues.length > 0) {
    // Acknowledged at the queue; workers drain backlog into primary
    const qRes = applyPoolLoad(activeQueues, writesAtApp, perNode);
    totalErrors += qRes.rejectedTotal;
    if (qRes.acceptedTotal > 0) {
      paths.push({
        label: 'Write (Ack at Queue)',
        acceptedRps: qRes.acceptedTotal,
        latencyMs: lbLatMs + appLatMs + qRes.avgStageLatencyMs + syncPenaltyMs,
      });
    }
    const backlogWithNew = prev.queueBacklog + qRes.acceptedTotal * dt;
    // Workers drain only if healthy workers & primary exist
    if (activeWorkers.length > 0 && activePrimaries.length > 0) {
      const workerTotalCap = activeWorkers.reduce((s, w) => s + perNode[w.id]!.effectiveCapacity, 0);
      const primaryRemainingCap = activePrimaries.reduce(
        (s, p) => s + Math.max(0, perNode[p.id]!.effectiveCapacity - perNode[p.id]!.offeredRps),
        0
      );
      const maxDrainByBacklog = backlogWithNew / dt;
      const drainRate = Math.min(maxDrainByBacklog, workerTotalCap, primaryRemainingCap);
      if (drainRate > 0) {
        applyPoolLoad(activeWorkers, drainRate, perNode);
        applyPoolLoad(activePrimaries, drainRate, perNode);
      }
      nextQueueBacklog = Math.max(0, backlogWithNew - drainRate * dt);
    } else {
      // Primary down or no workers -> writes wait in queue backlog
      nextQueueBacklog = backlogWithNew;
    }
  } else {
    // Direct app -> primary writes
    if (writesAtApp > 0) {
      if (activePrimaries.length > 0) {
        const wRes = applyPoolLoad(activePrimaries, writesAtApp, perNode);
        totalErrors += wRes.rejectedTotal;
        if (wRes.acceptedTotal > 0) {
          paths.push({
            label: 'Write (Primary DB)',
            acceptedRps: wRes.acceptedTotal,
            latencyMs: lbLatMs + appLatMs + wRes.avgStageLatencyMs + syncPenaltyMs,
          });
        }
      } else {
        totalErrors += writesAtApp;
      }
    }
  }

  // Compute replica lag from worst active replica utilisation (or 0 when sync replication is enabled)
  const maxReplicaUtil = activeReplicas.reduce(
    (mx, r) => Math.max(mx, perNode[r.id]?.utilisation ?? 0),
    0
  );
  const replicaLagSec = hasReplicaForLag
    ? computeReplicaLagSec(maxReplicaUtil, Boolean(config.syncReplication))
    : 0;

  if (
    hadHealthyPrimary &&
    !hasHealthyPrimaryNow &&
    !config.syncReplication &&
    activeQueues.length === 0 &&
    hasReplicaForLag &&
    writesOffered > 0
  ) {
    // Estimate writes lost inside the async replication lag window upon primary crash
    const prevReplicaMaxUtil = prev.nodes
      .filter((n) => n.kind === 'replica' && n.status === 'healthy')
      .reduce((mx, r) => {
        const cap = getEffectiveCapacity(r);
        const estRead = Number.isFinite(cap) && cap > 0 ? Math.min(1, (writesOffered * 0.2) / cap) : 0;
        return Math.max(mx, estRead);
      }, 0);
    const lagAtCrash = computeReplicaLagSec(prevReplicaMaxUtil, false);
    nextLostWriteCount += Math.max(1, Math.round(writesOffered * lagAtCrash));
  }

  // 5. Kubernetes HPA / Autoscaling step (deterministic cooldown = 2.0s sim time)
  // Any healthy HPA node activates autoscaling on nodes directly connected to/from it.
  const hpaTargets = new Set<string>();
  const healthyHpas = nodes.filter((n) => n.kind === 'hpa' && n.status === 'healthy');
  for (const hpa of healthyHpas) {
    let linkedCount = 0;
    for (const e of prev.edges) {
      if (e.disabled) continue;
      if (e.source === hpa.id && COMPONENT_SPECS[nodeMap.get(e.target)?.kind ?? 'client'].scalable) {
        hpaTargets.add(e.target);
        linkedCount += 1;
      } else if (e.target === hpa.id && COMPONENT_SPECS[nodeMap.get(e.source)?.kind ?? 'client'].scalable) {
        hpaTargets.add(e.source);
        linkedCount += 1;
      }
    }
    if (perNode[hpa.id]) {
      perNode[hpa.id]!.connected = linkedCount > 0;
    }
  }

  const SCALE_COOLDOWN_SEC = 2.0;
  nodes = nodes.map((n) => {
    if (!COMPONENT_SPECS[n.kind].scalable || n.status !== 'healthy') return n;
    const isAutoscaled = Boolean(n.autoscale || hpaTargets.has(n.id));
    const m = perNode[n.id];
    if (m) m.autoscaled = isAutoscaled;
    if (!isAutoscaled || !m || !m.connected) return n;

    const minR = Math.max(1, Math.floor(n.minReplicas ?? 1));
    const maxR = Math.max(minR, Math.floor(n.maxReplicas ?? 10));
    const curR = getNodeReplicas(n);
    const lastScale = n.lastScaleAtSec ?? -SCALE_COOLDOWN_SEC;
    if (nextTime - lastScale < SCALE_COOLDOWN_SEC - 1e-9) return n;

    if (m.utilisation > 0.7 && curR < maxR) {
      const nextR = curR + 1;
      m.replicas = nextR;
      return { ...n, replicas: nextR, lastScaleAtSec: nextTime };
    }
    if (m.utilisation < 0.3 && curR > minR) {
      const nextR = curR - 1;
      m.replicas = nextR;
      return { ...n, replicas: nextR, lastScaleAtSec: nextTime };
    }
    return n;
  });

  const totalAccepted = paths.reduce((sum, p) => sum + p.acceptedRps, 0);
  const weightedLatency =
    totalAccepted > 0
      ? paths.reduce((sum, p) => sum + p.acceptedRps * p.latencyMs, 0) / totalAccepted
      : 0;
  const clampedErrors = Math.min(totalOffered, Math.max(0, totalErrors));
  const errorRate = totalOffered > 0 ? clampedErrors / totalOffered : 0;

  return {
    state: {
      simTimeSec: nextTime,
      nodes,
      edges: prev.edges,
      queueBacklog: Number(nextQueueBacklog.toFixed(4)),
      primaryDownSinceSec,
      promotedNodeId,
      lostWriteCount: nextLostWriteCount,
    },
    metrics: {
      totalOfferedRps: totalOffered,
      totalAcceptedRps: totalAccepted,
      totalErrorRps: clampedErrors,
      errorRate,
      avgLatencyMs: weightedLatency,
      monthlyCost,
      queueBacklog: nextQueueBacklog,
      replicaLagSec,
      lostWritesTotal: nextLostWriteCount,
      primaryFailoverRemainingSec: failoverRemainingSec,
      activeAppCount: candidateApps.length,
      totalHealthyAppCount: allHealthyReachableApps.length,
      bypassedAppCount,
      bottleneck: nameBottleneck(
        nodes,
        perNode,
        failoverRemainingSec,
        bypassedAppCount,
        nextQueueBacklog,
        totalOffered,
        clampedErrors
      ),
      perNode,
      paths,
    },
  };
}
