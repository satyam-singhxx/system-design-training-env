import { computeReplicaLagSec, crashPrimary, stepSimulation } from './engine';
import {
  COMPONENT_SPECS,
  DEFAULT_SIM_CONFIG,
  type SimConfig,
  type SimEdge,
  type SimNode,
  type SimState,
} from './types';

export type MissionId = 1 | 2 | 3 | 4 | 5;

export interface MissionTopology {
  cdn: number;
  lb: number;
  app: number;
  cache: number;
  primary: number;
  replica: number;
  queue: number;
  worker: number;
  requestCoalescing: boolean;
  syncReplication: boolean;
}

export interface MissionCheck {
  label: string;
  actual: string;
  target: string;
  pass: boolean;
}

export interface MissionResult {
  missionId: MissionId;
  passed: boolean;
  monthlyCost: number;
  checks: MissionCheck[];
  summary: string;
  timelineNotes: string[];
}

export interface MissionDefinition {
  id: MissionId;
  title: string;
  prompt: string;
  constraints: string[];
  predictionQuestion: string;
  predictionOptions: Array<{ id: string; label: string }>;
  hints: string[];
  showCoalescingToggle: boolean;
  showSyncReplicationToggle: boolean;
  starterTopology: MissionTopology;
  referenceSolution: MissionTopology;
}

export function topologyMonthlyCost(t: MissionTopology): number {
  return (
    t.cdn * COMPONENT_SPECS.cdn.monthlyCost +
    t.lb * COMPONENT_SPECS.lb.monthlyCost +
    t.app * COMPONENT_SPECS.app.monthlyCost +
    t.cache * COMPONENT_SPECS.cache.monthlyCost +
    t.primary * COMPONENT_SPECS.primary.monthlyCost +
    t.replica * COMPONENT_SPECS.replica.monthlyCost +
    t.queue * COMPONENT_SPECS.queue.monthlyCost +
    t.worker * COMPONENT_SPECS.worker.monthlyCost
  );
}

/**
 * Builds a clean layered SimState from instance counts.
 */
export function buildStateFromTopology(t: MissionTopology): SimState {
  const nodes: SimNode[] = [
    { id: 'client-1', kind: 'client', label: 'Client', status: 'healthy', slowFactor: 1 },
    { id: 'dns-1', kind: 'dns', label: 'DNS', status: 'healthy', slowFactor: 1 },
  ];
  const edges: SimEdge[] = [
    { id: 'e-c-dns', source: 'client-1', target: 'dns-1' },
  ];

  const make = (kind: SimNode['kind'], count: number, prefix: string): string[] => {
    const ids: string[] = [];
    for (let i = 1; i <= count; i++) {
      const id = `${prefix}-${i}`;
      nodes.push({
        id,
        kind,
        label: `${COMPONENT_SPECS[kind].shortLabel} ${i}`,
        status: 'healthy',
        slowFactor: 1,
      });
      ids.push(id);
    }
    return ids;
  };

  const cdns = make('cdn', t.cdn, 'cdn');
  const lbs = make('lb', t.lb, 'lb');
  const apps = make('app', t.app, 'app');
  const caches = make('cache', t.cache, 'cache');
  const primaries = make('primary', t.primary, 'primary');
  const replicas = make('replica', t.replica, 'replica');
  const queues = make('queue', t.queue, 'queue');
  const workers = make('worker', t.worker, 'worker');

  const connectAll = (sources: string[], targets: string[]) => {
    for (const s of sources) {
      for (const trg of targets) {
        edges.push({ id: `e-${s}-${trg}`, source: s, target: trg });
      }
    }
  };

  connectAll(['dns-1'], cdns);
  if (lbs.length > 0) {
    connectAll(['dns-1'], lbs);
    connectAll(lbs, apps);
  } else {
    connectAll(['dns-1'], apps);
  }

  if (caches.length > 0) {
    connectAll(apps, caches);
    connectAll(caches, primaries);
    connectAll(caches, replicas);
  } else {
    connectAll(apps, primaries);
    connectAll(apps, replicas);
  }

  if (queues.length > 0) {
    connectAll(apps, queues);
    connectAll(queues, workers);
    connectAll(workers, primaries);
    connectAll(workers, replicas);
  } else {
    connectAll(apps, primaries);
  }

  return {
    simTimeSec: 0,
    nodes,
    edges,
    queueBacklog: 0,
    primaryDownSinceSec: null,
    promotedNodeId: null,
    lostWriteCount: 0,
  };
}

export const MISSIONS: MissionDefinition[] = [
  {
    id: 1,
    title: 'Cost-Efficient Read-Heavy Scale',
    prompt: 'Serve 10,000 req/s at 90% reads while staying under budget, low error rate, and low latency.',
    constraints: [
      'Traffic: 10,000 req/s, 90% reads (9,000 r/s, 1,000 w/s)',
      'Monthly cost ≤ $2,500',
      'Error rate < 1%',
      'Traffic-weighted avg latency < 100 ms',
    ],
    predictionQuestion: 'Before running: what do you predict happens with the starter architecture?',
    predictionOptions: [
      { id: 'pass', label: 'Passes all checks' },
      { id: 'app_sat', label: 'App servers saturate (errors and/or >100 ms latency)' },
      { id: 'db_sat', label: 'Primary DB saturates first' },
      { id: 'over_budget', label: 'Meets latency/errors but exceeds $2,500 budget' },
    ],
    hints: [
      'With 1 CDN ($100), 2,700 static reads/s stay off the App tier, leaving 7,300 req/s for LB + App.',
      'Each App holds 1,000 req/s. At 81% utilisation (9 Apps), stage latency is ~106 ms, and 10 Apps drop it to ~74 ms!',
    ],
    showCoalescingToggle: false,
    showSyncReplicationToggle: false,
    starterTopology: {
      cdn: 1, lb: 1, app: 4, cache: 1, primary: 1, replica: 1, queue: 0, worker: 0,
      requestCoalescing: false, syncReplication: false,
    },
    referenceSolution: {
      cdn: 1, lb: 1, app: 10, cache: 1, primary: 1, replica: 1, queue: 0, worker: 0,
      requestCoalescing: false, syncReplication: false,
    },
  },
  {
    id: 2,
    title: 'Single-Instance Failure Resilience',
    prompt: 'Handle 2,000 req/s (90% reads) and survive killing ANY single instance of LB, App, Cache, Primary, or Replica.',
    constraints: [
      'Traffic: 2,000 req/s (90% reads)',
      'Kill any one LB, App, Cache, Primary, or Replica (CDN & DNS exempt)',
      'Error rate < 1% after 15 s',
      'Monthly cost ≤ $2,000',
    ],
    predictionQuestion: 'Before running: if we kill one instance at a time, what fails first in the starter setup?',
    predictionOptions: [
      { id: 'pass', label: 'Survives every single-instance failure under $2,000' },
      { id: 'lb_spof', label: 'Killing the lone LB causes 100% errors' },
      { id: 'app_cap', label: 'Remaining App servers cannot hold the load' },
      { id: 'no_replica', label: 'Primary crash cannot recover in 15 s' },
    ],
    hints: [
      'You need at least 2 LBs ($100), 3 Apps ($300), 2 Caches ($300), 1 Primary ($400), and 2 Replicas ($600).',
      'Total without CDN = $1,700 (or $1,800 with CDN) — safely under $2,000! Wait: after killing Primary, failover promotes a Replica at 10 s, so errors are 0% by 15 s.',
    ],
    showCoalescingToggle: false,
    showSyncReplicationToggle: false,
    starterTopology: {
      cdn: 1, lb: 1, app: 2, cache: 1, primary: 1, replica: 1, queue: 0, worker: 0,
      requestCoalescing: false, syncReplication: false,
    },
    referenceSolution: {
      cdn: 1, lb: 2, app: 3, cache: 2, primary: 1, replica: 2, queue: 0, worker: 0,
      requestCoalescing: false, syncReplication: false,
    },
  },
  {
    id: 3,
    title: 'Cache Flush & Stampede Defense',
    prompt: 'At 5,000 req/s (90% reads), the cache flushes to 0% hit rate and recovers linearly over 30 s. Keep errors under 1%.',
    constraints: [
      'Traffic: 5,000 req/s, 90% reads',
      'Cache hit rate drops to 0% at t = 0, recovers linearly to 80% over 30 s',
      'Error rate < 1% throughout the entire 30 s recovery',
      'Request-coalescing toggle cuts DB misses by 80%',
    ],
    predictionQuestion: 'Before running: what happens right after the cache flushes to 0% hit rate?',
    predictionOptions: [
      { id: 'pass', label: 'Stays under 1% errors throughout recovery' },
      { id: 'db_stampede', label: 'Primary DB saturates from un-coalesced cache misses' },
      { id: 'app_sat', label: 'App tier drops requests immediately' },
      { id: 'cache_sat', label: 'Cache itself runs out of capacity' },
    ],
    hints: [
      'In steady state (80% hit rate), 1 Primary handles 630 misses + 500 writes = 1,130 req/s (0% errors). When the cache flushes to 0%, all 3,150 dynamic reads hit Primary + 500 writes = 3,650 req/s (33.0% peak errors!).',
      'Enabling Request Coalescing cuts DB misses by 80% (to 630/s), dropping Primary back to 1,130 req/s with 0.00% errors throughout the entire 30 s recovery.',
    ],
    showCoalescingToggle: true,
    showSyncReplicationToggle: false,
    starterTopology: {
      cdn: 1, lb: 1, app: 4, cache: 1, primary: 1, replica: 0, queue: 0, worker: 0,
      requestCoalescing: false, syncReplication: false,
    },
    referenceSolution: {
      cdn: 1, lb: 1, app: 4, cache: 1, primary: 1, replica: 0, queue: 0, worker: 0,
      requestCoalescing: true, syncReplication: false,
    },
  },
  {
    id: 4,
    title: 'Zero Data Loss Primary Failover',
    prompt: 'Replica lag = 0.1 s / (1 − min(util, 0.95)). Crash the primary database and lose zero acknowledged writes.',
    constraints: [
      'Traffic: 2,000 req/s, 70% reads (600 writes/s)',
      'Replica lag formula: 0.1 / (1 − min(utilisation, 0.95))',
      'Primary crashes abruptly at t = 2 s',
      'Lose 0 acknowledged writes (Sync Replication adds +10 ms writes)',
    ],
    predictionQuestion: 'Before running: when the primary crashes, will any acknowledged writes be lost?',
    predictionOptions: [
      { id: 'zero_loss', label: 'Zero acknowledged writes lost' },
      { id: 'async_loss', label: 'Some acknowledged writes are lost inside the replica lag window' },
      { id: 'no_replica', label: 'No replica available to promote' },
    ],
    hints: [
      'Under async replication, acknowledged writes still in transit within the lag window vanish when the primary dies.',
      'Turn on Sync Replication (+10 ms write latency, 0 s replica lag) with a healthy Replica connected to guarantee 0 lost acknowledged writes.',
    ],
    showCoalescingToggle: false,
    showSyncReplicationToggle: true,
    starterTopology: {
      cdn: 1, lb: 1, app: 2, cache: 1, primary: 1, replica: 1, queue: 0, worker: 0,
      requestCoalescing: false, syncReplication: false,
    },
    referenceSolution: {
      cdn: 1, lb: 1, app: 2, cache: 1, primary: 1, replica: 1, queue: 0, worker: 0,
      requestCoalescing: false, syncReplication: true,
    },
  },
  {
    id: 5,
    title: 'Write Spike & Queue Drain',
    prompt: 'Baseline 2,000 req/s (90% reads: 1,800 r/s, 200 w/s). Writes spike to 3,000/s for 60 s. Keep 0 errors and drain backlog within 120 s after the spike.',
    constraints: [
      'Baseline: 1,800 reads/s + 200 writes/s',
      'Spike (60 s): 1,800 reads/s + 3,000 writes/s (4,800 total req/s)',
      'Zero errors during and after the spike',
      'Queue backlog drains completely within 120 s after spike ends',
    ],
    predictionQuestion: 'Before running: what happens during the 60 s write spike and 120 s drain window?',
    predictionOptions: [
      { id: 'pass', label: '0 errors and backlog drains within 120 s' },
      { id: 'errors_spike', label: 'Requests fail with errors during the spike' },
      { id: 'backlog_stuck', label: '0 errors, but backlog does NOT finish draining in 120 s' },
    ],
    hints: [
      'Peak LB+App load = 1,260 dynamic reads + 3,000 writes = 4,260 req/s → you need at least 5 App servers.',
      'Total writes over 180 s = 60×3,000 + 120×200 = 204,000 → average drain needed ≥ 1,134/s → 6 Workers (1,200/s) drain the backlog in 108 s ≤ 120 s!',
    ],
    showCoalescingToggle: false,
    showSyncReplicationToggle: false,
    starterTopology: {
      cdn: 1, lb: 1, app: 3, cache: 1, primary: 1, replica: 1, queue: 1, worker: 3,
      requestCoalescing: false, syncReplication: false,
    },
    referenceSolution: {
      cdn: 1, lb: 1, app: 5, cache: 1, primary: 1, replica: 1, queue: 1, worker: 6,
      requestCoalescing: false, syncReplication: false,
    },
  },
];

export function evaluateMission(id: MissionId, topology: MissionTopology): MissionResult {
  const cost = topologyMonthlyCost(topology);
  const dt = 0.1;

  if (id === 1) {
    const state = buildStateFromTopology(topology);
    const cfg: SimConfig = {
      ...DEFAULT_SIM_CONFIG,
      dtSec: dt,
      trafficRps: 10000,
      readRatio: 0.9,
      requestCoalescing: topology.requestCoalescing,
      syncReplication: topology.syncReplication,
    };
    const tick = stepSimulation(state, cfg);
    const m = tick.metrics;
    const checks: MissionCheck[] = [
      { label: 'Monthly cost', actual: `$${cost.toLocaleString()}`, target: '≤ $2,500', pass: cost <= 2500 },
      { label: 'Error rate', actual: `${(m.errorRate * 100).toFixed(2)}%`, target: '< 1%', pass: m.errorRate < 0.01 },
      { label: 'Avg latency', actual: `${m.avgLatencyMs.toFixed(1)} ms`, target: '< 100 ms', pass: m.avgLatencyMs > 0 && m.avgLatencyMs < 100 },
    ];
    const passed = checks.every((c) => c.pass);
    return {
      missionId: 1,
      passed,
      monthlyCost: cost,
      checks,
      summary: passed
        ? `Passed! Sustained 10,000 req/s at ${m.avgLatencyMs.toFixed(1)} ms with ${(m.errorRate * 100).toFixed(2)}% errors for $${cost}/mo.`
        : `Failed — ${m.bottleneck}`,
      timelineNotes: [`Avg latency includes teaching approximation: ${m.avgLatencyMs.toFixed(1)} ms across active paths.`],
    };
  }

  if (id === 2) {
    const targets: Array<{ kind: SimNode['kind']; label: string }> = [
      { kind: 'lb', label: 'Kill 1 LB' },
      { kind: 'app', label: 'Kill 1 App' },
      { kind: 'cache', label: 'Kill 1 Cache' },
      { kind: 'primary', label: 'Kill Primary' },
      { kind: 'replica', label: 'Kill 1 Replica' },
    ];
    const cfg: SimConfig = {
      ...DEFAULT_SIM_CONFIG,
      dtSec: dt,
      trafficRps: 2000,
      readRatio: 0.9,
      requestCoalescing: topology.requestCoalescing,
      syncReplication: topology.syncReplication,
    };
    const checks: MissionCheck[] = [
      { label: 'Monthly cost', actual: `$${cost.toLocaleString()}`, target: '≤ $2,000', pass: cost <= 2000 },
    ];
    const timelineNotes: string[] = [];

    for (const trg of targets) {
      let st = buildStateFromTopology(topology);
      const victim = st.nodes.find((n) => n.kind === trg.kind);
      if (!victim) {
        checks.push({ label: `${trg.label} (err @ 15 s)`, actual: 'Missing', target: '< 1%', pass: false });
        continue;
      }
      st = {
        ...st,
        nodes: st.nodes.map((n) => (n.id === victim.id ? { ...n, status: 'dead' } : n)),
      };
      // Run 15.2 s so 10 s failover promotion completes before checking error rate
      let last = stepSimulation(st, cfg);
      for (let i = 1; i < 152; i++) {
        last = stepSimulation(last.state, cfg);
      }
      const errPct = last.metrics.errorRate * 100;
      checks.push({
        label: `${trg.label} (err @ 15 s)`,
        actual: `${errPct.toFixed(2)}%`,
        target: '< 1%',
        pass: last.metrics.errorRate < 0.01,
      });
      if (last.state.promotedNodeId) {
        timelineNotes.push(`${trg.label}: Replica ${last.state.promotedNodeId} promoted to Primary after 10 s.`);
      } else if (last.metrics.errorRate >= 0.01) {
        timelineNotes.push(`${trg.label}: ${last.metrics.bottleneck}`);
      }
    }

    const passed = checks.every((c) => c.pass);
    return {
      missionId: 2,
      passed,
      monthlyCost: cost,
      checks,
      summary: passed
        ? `Passed! Survived killing any single LB, App, Cache, Primary, or Replica under $${cost}/mo.`
        : 'Failed — one or more single-instance failures exceeded 1% errors after 15 s or exceeded $2,000.',
      timelineNotes,
    };
  }

  if (id === 3) {
    let st = buildStateFromTopology(topology);
    let maxErr = 0;
    let worstBottleneck = '';
    // Simulate 30 s linear recovery: hit rate 0 -> 0.8
    const steps = 300;
    for (let i = 0; i <= steps; i++) {
      const hitRate = 0.8 * (i / steps);
      const res = stepSimulation(st, {
        ...DEFAULT_SIM_CONFIG,
        dtSec: dt,
        trafficRps: 5000,
        readRatio: 0.9,
        cacheHitRate: hitRate,
        requestCoalescing: topology.requestCoalescing,
        syncReplication: topology.syncReplication,
      });
      st = res.state;
      if (res.metrics.errorRate > maxErr) {
        maxErr = res.metrics.errorRate;
        worstBottleneck = res.metrics.bottleneck;
      }
    }
    const checks: MissionCheck[] = [
      {
        label: 'Peak error rate (0→80% recovery)',
        actual: `${(maxErr * 100).toFixed(2)}%`,
        target: '< 1%',
        pass: maxErr < 0.01,
      },
    ];
    const passed = checks.every((c) => c.pass);
    return {
      missionId: 3,
      passed,
      monthlyCost: cost,
      checks,
      summary: passed
        ? `Passed! Survived full cache flush with peak error ${(maxErr * 100).toFixed(2)}% (coalescing ${topology.requestCoalescing ? 'ON' : 'OFF'}).`
        : `Failed — peak error ${(maxErr * 100).toFixed(2)}%. ${worstBottleneck}`,
      timelineNotes: [
        topology.requestCoalescing
          ? 'Request coalescing cut DB misses by 80% during recovery.'
          : 'Request coalescing was OFF — full miss storm hit the database tier.',
      ],
    };
  }

  if (id === 4) {
    let st = buildStateFromTopology(topology);
    const cfg: SimConfig = {
      ...DEFAULT_SIM_CONFIG,
      dtSec: dt,
      trafficRps: 2000,
      readRatio: 0.7,
      requestCoalescing: topology.requestCoalescing,
      syncReplication: topology.syncReplication,
    };
    // Warm up for 2 s before crashing primary
    let lastTick = stepSimulation(st, cfg);
    st = lastTick.state;
    for (let i = 1; i < 20; i++) {
      lastTick = stepSimulation(st, cfg);
      st = lastTick.state;
    }
    const preLag = lastTick.metrics.replicaLagSec;
    const writePath = lastTick.metrics.paths.find((p) => p.label.startsWith('Write'));
    const writeLatMs = writePath?.latencyMs ?? 0;

    // Crash primary via pure engine helper (computes exact async lag-window loss)
    const primary = st.nodes.find((n) => n.kind === 'primary');
    if (primary) {
      st = crashPrimary(st, primary.id, lastTick.metrics, cfg);
    }
    // Run 12 s post-crash
    let lost = 0;
    for (let i = 0; i < 120; i++) {
      const r = stepSimulation(st, cfg);
      st = r.state;
      lost = r.metrics.lostWritesTotal;
    }
    const replicaPresent = topology.replica > 0;
    const expectedLag = replicaPresent ? computeReplicaLagSec(0, topology.syncReplication) : 0;
    const checks: MissionCheck[] = [
      { label: 'Healthy replica available', actual: `${topology.replica}`, target: '≥ 1', pass: replicaPresent },
      { label: 'Acknowledged writes lost', actual: `${lost}`, target: '0', pass: replicaPresent && lost === 0 },
    ];
    const passed = checks.every((c) => c.pass);
    return {
      missionId: 4,
      passed,
      monthlyCost: cost,
      checks,
      summary: passed
        ? `Passed! Crashed primary lost 0 acknowledged writes (sync replication ${topology.syncReplication ? 'ON, +10 ms writes' : 'OFF'}).`
        : `Failed — lost ${lost} acknowledged write${lost === 1 ? '' : 's'} within the ${(preLag || expectedLag).toFixed(2)} s async lag window.`,
      timelineNotes: [
        `Pre-crash replica lag: ${preLag.toFixed(3)} s · Write path latency: ${writeLatMs.toFixed(1)} ms.`,
        st.promotedNodeId ? `Replica ${st.promotedNodeId} promoted to Primary after 10 s.` : 'No replica promoted.',
      ],
    };
  }

  // Mission 5: 1,800 r/s + 200 w/s baseline -> 60 s spike (1,800 r/s + 3,000 w/s = 4,800 req/s) -> 120 s drain
  let st = buildStateFromTopology(topology);
  let maxErr = 0;
  let peakBacklog = 0;
  let worstErrReason = '';

  const runPhase = (seconds: number, trafficRps: number, readRatio: number) => {
    const n = Math.round(seconds / dt);
    const cfg: SimConfig = {
      ...DEFAULT_SIM_CONFIG,
      dtSec: dt,
      trafficRps,
      readRatio,
      requestCoalescing: topology.requestCoalescing,
      syncReplication: topology.syncReplication,
    };
    for (let i = 0; i < n; i++) {
      const r = stepSimulation(st, cfg);
      st = r.state;
      if (r.metrics.errorRate > maxErr) {
        maxErr = r.metrics.errorRate;
        worstErrReason = r.metrics.bottleneck;
      }
      if (r.metrics.queueBacklog > peakBacklog) {
        peakBacklog = r.metrics.queueBacklog;
      }
    }
  };

  runPhase(5, 2000, 0.9);
  runPhase(60, 4800, 1800 / 4800);
  const backlogAfterSpike = st.queueBacklog;
  runPhase(120, 2000, 0.9);
  const backlogAfterDrain = st.queueBacklog;

  const checks: MissionCheck[] = [
    { label: 'Max error rate', actual: `${(maxErr * 100).toFixed(2)}%`, target: '0%', pass: maxErr === 0 },
    {
      label: 'Queue backlog @ +120 s',
      actual: `${Math.round(backlogAfterDrain).toLocaleString()}`,
      target: '0',
      pass: backlogAfterDrain <= 0.5,
    },
  ];
  const passed = checks.every((c) => c.pass);
  return {
    missionId: 5,
    passed,
    monthlyCost: cost,
    checks,
    summary: passed
      ? `Passed! Absorbed 3,000 w/s spike (peak backlog ${Math.round(peakBacklog).toLocaleString()}) with 0 errors and drained within 120 s.`
      : `Failed — ${maxErr > 0 ? worstErrReason : `${Math.round(backlogAfterDrain).toLocaleString()} writes still stuck in backlog after 120 s.`}`,
    timelineNotes: [
      `Backlog right after 60 s spike: ${Math.round(backlogAfterSpike).toLocaleString()} writes.`,
      `Backlog 120 s post-spike: ${Math.round(backlogAfterDrain).toLocaleString()} writes.`,
    ],
  };
}
