import { describe, expect, it } from 'vitest';
import { computeStageLatencyMs, stepSimulation } from '../engine';
import { createCloudK8sPreset, createStarterPreset } from '../presets';
import { COMPONENT_SPECS, DEFAULT_SIM_CONFIG, type SimConfig, type SimState } from '../types';

function runFor(state: SimState, config: SimConfig, seconds: number) {
  let cur = state;
  let last = stepSimulation(cur, config);
  const steps = Math.round(seconds / config.dtSec);
  cur = last.state;
  for (let i = 1; i < steps; i++) {
    last = stepSimulation(cur, config);
    cur = last.state;
  }
  return last;
}

describe('simulation specs & latency formula', () => {
  it('matches exact per-instance specs from prompt', () => {
    expect(COMPONENT_SPECS.cdn).toMatchObject({ capacityRps: 50000, baseLatencyMs: 10, monthlyCost: 100 });
    expect(COMPONENT_SPECS.lb).toMatchObject({ capacityRps: 50000, baseLatencyMs: 1, monthlyCost: 50 });
    expect(COMPONENT_SPECS.app).toMatchObject({ capacityRps: 1000, baseLatencyMs: 20, monthlyCost: 100 });
    expect(COMPONENT_SPECS.cache).toMatchObject({ capacityRps: 20000, baseLatencyMs: 2, monthlyCost: 150 });
    expect(COMPONENT_SPECS.primary).toMatchObject({ capacityRps: 2000, baseLatencyMs: 10, monthlyCost: 400 });
    expect(COMPONENT_SPECS.replica).toMatchObject({ capacityRps: 2000, baseLatencyMs: 10, monthlyCost: 300 });
    expect(COMPONENT_SPECS.queue).toMatchObject({ capacityRps: 20000, baseLatencyMs: 5, monthlyCost: 100 });
    expect(COMPONENT_SPECS.worker).toMatchObject({ capacityRps: 200, baseLatencyMs: 50, monthlyCost: 80 });
    expect(COMPONENT_SPECS.dns.monthlyCost).toBe(0);
    expect(COMPONENT_SPECS.client.monthlyCost).toBe(0);
    expect(COMPONENT_SPECS.dns.capacityRps).toBe(Number.POSITIVE_INFINITY);
  });

  it('computes stage latency = base / (1 - min(util, 0.95))', () => {
    expect(computeStageLatencyMs(20, 0)).toBeCloseTo(20, 5);
    expect(computeStageLatencyMs(20, 0.5)).toBeCloseTo(40, 5);
    expect(computeStageLatencyMs(10, 0.95)).toBeCloseTo(200, 5);
    // Above 0.95 caps at 0.95
    expect(computeStageLatencyMs(10, 1.5)).toBeCloseTo(200, 5);
  });
});

describe('routing rules', () => {
  it('routes 30% of reads to CDN when connected, and falls back to App without CDN', () => {
    const starter = createStarterPreset().state;
    const cfg: SimConfig = { ...DEFAULT_SIM_CONFIG, trafficRps: 1000, readRatio: 1 };
    const withCdn = stepSimulation(starter, cfg);
    expect(withCdn.metrics.perNode['cdn-1']!.offeredRps).toBeCloseTo(300, 3);
    expect(withCdn.metrics.perNode['lb-1']!.offeredRps).toBeCloseTo(700, 3);

    const noCdn: SimState = {
      ...starter,
      nodes: starter.nodes.filter((n) => n.kind !== 'cdn'),
    };
    const withoutCdn = stepSimulation(noCdn, cfg);
    expect(withoutCdn.metrics.perNode['lb-1']!.offeredRps).toBeCloseTo(1000, 3);
  });

  it('sends traffic to only ONE app instance when no LB is connected', () => {
    const state: SimState = {
      simTimeSec: 0,
      nodes: [
        { id: 'c', kind: 'client', label: 'Client', status: 'healthy', slowFactor: 1 },
        { id: 'a1', kind: 'app', label: 'App 1', status: 'healthy', slowFactor: 1 },
        { id: 'a2', kind: 'app', label: 'App 2', status: 'healthy', slowFactor: 1 },
        { id: 'p', kind: 'primary', label: 'Primary', status: 'healthy', slowFactor: 1 },
      ],
      edges: [
        { id: 'e1', source: 'c', target: 'a1' },
        { id: 'e2', source: 'c', target: 'a2' },
        { id: 'e3', source: 'a1', target: 'p' },
        { id: 'e4', source: 'a2', target: 'p' },
      ],
      queueBacklog: 0,
      primaryDownSinceSec: null,
      promotedNodeId: null,
      lostWriteCount: 0,
    };
    const res = stepSimulation(state, { ...DEFAULT_SIM_CONFIG, trafficRps: 1200, readRatio: 0.5 });
    expect(res.metrics.perNode['a1']!.offeredRps).toBeCloseTo(1200, 3);
    expect(res.metrics.perNode['a2']!.offeredRps).toBe(0);
    expect(res.metrics.bypassedAppCount).toBe(1);
    expect(res.metrics.totalErrorRps).toBeCloseTo(200, 3); // 1200 - 1000 cap
  });

  it('splits cache misses evenly across primary and replicas while writes skip cache', () => {
    const starter = createStarterPreset().state;
    const cfg: SimConfig = { ...DEFAULT_SIM_CONFIG, trafficRps: 2000, readRatio: 0.8 };
    // Reads = 1600 -> static CDN 480, dynamic 1120 -> cache hits 896, misses 224 -> 112 primary, 112 replica
    // Writes = 400 -> skip cache -> primary
    const res = stepSimulation(starter, cfg);
    expect(res.metrics.perNode['cache-1']!.offeredRps).toBeCloseTo(1120, 3);
    expect(res.metrics.perNode['replica-1']!.offeredRps).toBeCloseTo(112, 3);
    expect(res.metrics.perNode['primary-1']!.offeredRps).toBeCloseTo(112 + 400, 3);
    expect(res.metrics.errorRate).toBe(0);
  });

  it('gives unconnected components zero load', () => {
    const starter = createStarterPreset().state;
    const withOrphan: SimState = {
      ...starter,
      nodes: [
        ...starter.nodes,
        { id: 'orphan', kind: 'app', label: 'Orphan App', status: 'healthy', slowFactor: 1 },
      ],
    };
    const res = stepSimulation(withOrphan, DEFAULT_SIM_CONFIG);
    expect(res.metrics.perNode['orphan']!.offeredRps).toBe(0);
    expect(res.metrics.perNode['orphan']!.connected).toBe(false);
    // Cost still counts deployed instance
    expect(res.metrics.monthlyCost).toBe(
      stepSimulation(starter, DEFAULT_SIM_CONFIG).metrics.monthlyCost + 100
    );
  });

  it('acknowledges writes at the queue and drains via workers into primary', () => {
    const state: SimState = {
      simTimeSec: 0,
      nodes: [
        { id: 'c', kind: 'client', label: 'Client', status: 'healthy', slowFactor: 1 },
        { id: 'lb', kind: 'lb', label: 'LB', status: 'healthy', slowFactor: 1 },
        { id: 'a1', kind: 'app', label: 'App', status: 'healthy', slowFactor: 1 },
        { id: 'q', kind: 'queue', label: 'Queue', status: 'healthy', slowFactor: 1 },
        { id: 'w1', kind: 'worker', label: 'Worker', status: 'healthy', slowFactor: 1 },
        { id: 'p', kind: 'primary', label: 'Primary', status: 'healthy', slowFactor: 1 },
      ],
      edges: [
        { id: 'e1', source: 'c', target: 'lb' },
        { id: 'e2', source: 'lb', target: 'a1' },
        { id: 'e3', source: 'a1', target: 'q' },
        { id: 'e4', source: 'q', target: 'w1' },
        { id: 'e5', source: 'w1', target: 'p' },
      ],
      queueBacklog: 0,
      primaryDownSinceSec: null,
      promotedNodeId: null,
      lostWriteCount: 0,
    };
    // 500 writes/s arrive, 1 worker drains 200/s -> backlog grows 300/s -> 300 after 1s
    const after1s = runFor(state, { ...DEFAULT_SIM_CONFIG, trafficRps: 500, readRatio: 0 }, 1.0);
    expect(after1s.metrics.errorRate).toBe(0);
    expect(after1s.metrics.queueBacklog).toBeCloseTo(300, 1);
  });
});

describe('primary failover & determinism', () => {
  it('fails direct writes for 10s when primary dies, then promotes a healthy replica', () => {
    const starter = createStarterPreset().state;
    const deadPrimary: SimState = {
      ...starter,
      nodes: starter.nodes.map((n) => (n.id === 'primary-1' ? { ...n, status: 'dead' } : n)),
    };
    const cfg: SimConfig = { ...DEFAULT_SIM_CONFIG, trafficRps: 1000, readRatio: 0.5 };

    // At t = 5s: still failing writes, replica not promoted yet
    const at5s = runFor(deadPrimary, cfg, 5.0);
    expect(at5s.metrics.primaryFailoverRemainingSec).not.toBeNull();
    expect(at5s.metrics.totalErrorRps).toBeGreaterThan(0);
    expect(at5s.state.nodes.find((n) => n.id === 'replica-1')!.kind).toBe('replica');

    // At t = 10.1s: replica promoted to primary, writes succeed with 0 errors
    const at10s = runFor(deadPrimary, cfg, 10.1);
    expect(at10s.state.promotedNodeId).toBe('replica-1');
    expect(at10s.state.nodes.find((n) => n.id === 'replica-1')!.kind).toBe('primary');
    expect(at10s.metrics.totalErrorRps).toBeCloseTo(0, 3);
  });

  it('buffers writes in queue with zero errors during 10s primary failover, then drains after promotion', () => {
    const state: SimState = {
      simTimeSec: 0,
      nodes: [
        { id: 'c', kind: 'client', label: 'Client', status: 'healthy', slowFactor: 1 },
        { id: 'lb', kind: 'lb', label: 'LB', status: 'healthy', slowFactor: 1 },
        { id: 'a1', kind: 'app', label: 'App', status: 'healthy', slowFactor: 1 },
        { id: 'q', kind: 'queue', label: 'Queue', status: 'healthy', slowFactor: 1 },
        { id: 'w1', kind: 'worker', label: 'Worker', status: 'healthy', slowFactor: 1 },
        { id: 'p', kind: 'primary', label: 'Primary', status: 'dead', slowFactor: 1 },
        { id: 'r', kind: 'replica', label: 'Replica', status: 'healthy', slowFactor: 1 },
      ],
      edges: [
        { id: 'e1', source: 'c', target: 'lb' },
        { id: 'e2', source: 'lb', target: 'a1' },
        { id: 'e3', source: 'a1', target: 'q' },
        { id: 'e4', source: 'q', target: 'w1' },
        { id: 'e5', source: 'w1', target: 'p' },
        { id: 'e6', source: 'w1', target: 'r' },
        { id: 'e7', source: 'a1', target: 'r' },
      ],
      queueBacklog: 0,
      primaryDownSinceSec: null,
      promotedNodeId: null,
      lostWriteCount: 0,
    };
    const cfg: SimConfig = { ...DEFAULT_SIM_CONFIG, trafficRps: 100, readRatio: 0 };
    const at5s = runFor(state, cfg, 5.0);
    expect(at5s.metrics.errorRate).toBe(0);
    expect(at5s.metrics.queueBacklog).toBeCloseTo(500, 1);
    const at10s = runFor(state, cfg, 10.1);
    expect(at10s.state.promotedNodeId).toBe('r');
    const at25s = runFor(at10s.state, cfg, 15.0);
    expect(at25s.metrics.queueBacklog).toBeCloseTo(0, 1);
  });

  it('produces identical deterministic outputs across repeated runs', () => {
    const starter = createStarterPreset().state;
    const cfg: SimConfig = { ...DEFAULT_SIM_CONFIG, trafficRps: 2500, readRatio: 0.85 };
    const runA = runFor(starter, cfg, 3.0);
    const runB = runFor(starter, cfg, 3.0);
    expect(runA.metrics.avgLatencyMs).toBe(runB.metrics.avgLatencyMs);
    expect(runA.metrics.errorRate).toBe(runB.metrics.errorRate);
    expect(runA.metrics.queueBacklog).toBe(runB.metrics.queueBacklog);
    expect(runA.metrics.bottleneck).toBe(runB.metrics.bottleneck);
  });
});

describe('cloud, container, Kubernetes & HPA autoscaling extensions', () => {
  it('routes WAF -> API Gateway -> CDN/S3 -> K8s Ingress -> Pods + Docker cleanly', () => {
    const preset = createCloudK8sPreset().state;
    const cfg: SimConfig = { ...DEFAULT_SIM_CONFIG, trafficRps: 4000, readRatio: 0.85 };
    const tick = stepSimulation(preset, cfg);
    expect(tick.metrics.perNode['waf-1']!.offeredRps).toBeCloseTo(4000, 1);
    expect(tick.metrics.perNode['s3-1']!.offeredRps).toBeGreaterThan(0);
    expect(tick.metrics.perNode['gw-1']!.offeredRps).toBeGreaterThan(0);
    expect(tick.metrics.perNode['ing-1']!.offeredRps).toBeGreaterThan(0);
    expect(tick.metrics.perNode['pod-1']!.offeredRps).toBeGreaterThan(0);
    expect(tick.metrics.perNode['docker-1']!.offeredRps).toBeGreaterThan(0);
    expect(tick.metrics.perNode['hpa-1']!.connected).toBe(true);
    expect(tick.metrics.errorRate).toBe(0);
  });

  it('autoscales K8s Pods up under >70% load and scales back down under <30% load deterministically', () => {
    const state: SimState = {
      simTimeSec: 0,
      nodes: [
        { id: 'c', kind: 'client', label: 'Client', status: 'healthy', slowFactor: 1 },
        { id: 'ing', kind: 'ingress', label: 'Ingress', status: 'healthy', slowFactor: 1 },
        {
          id: 'pod',
          kind: 'pod',
          label: 'API Pod',
          status: 'healthy',
          slowFactor: 1,
          replicas: 1,
          minReplicas: 1,
          maxReplicas: 5,
        },
        { id: 'hpa', kind: 'hpa', label: 'HPA', status: 'healthy', slowFactor: 1 },
        { id: 'p', kind: 'primary', label: 'Primary', status: 'healthy', slowFactor: 1 },
      ],
      edges: [
        { id: 'e1', source: 'c', target: 'ing' },
        { id: 'e2', source: 'ing', target: 'pod' },
        { id: 'e3', source: 'hpa', target: 'pod' },
        { id: 'e4', source: 'pod', target: 'p' },
      ],
      queueBacklog: 0,
      primaryDownSinceSec: null,
      promotedNodeId: null,
      lostWriteCount: 0,
    };

    // High load forces HPA to scale up beyond 1 replica
    const highCfg: SimConfig = { ...DEFAULT_SIM_CONFIG, trafficRps: 2500, readRatio: 0.9 };
    const afterHigh = runFor(state, highCfg, 6.0);
    const podHigh = afterHigh.state.nodes.find((n) => n.id === 'pod')!;
    expect(podHigh.replicas).toBeGreaterThanOrEqual(2);
    expect(afterHigh.metrics.monthlyCost).toBeGreaterThan(state.nodes.length * 10);

    // Low load forces HPA to scale back down toward minReplicas
    const lowCfg: SimConfig = { ...DEFAULT_SIM_CONFIG, trafficRps: 200, readRatio: 0.9 };
    const afterLow = runFor(afterHigh.state, lowCfg, 8.0);
    const podLow = afterLow.state.nodes.find((n) => n.id === 'pod')!;
    expect(podLow.replicas).toBeLessThan(podHigh.replicas!);
    expect(podLow.replicas).toBeGreaterThanOrEqual(1);
  });
});
