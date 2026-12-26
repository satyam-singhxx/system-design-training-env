export type ComponentKind =
  | 'client'
  | 'dns'
  | 'cdn'
  | 'lb'
  | 'app'
  | 'cache'
  | 'primary'
  | 'replica'
  | 'queue'
  | 'worker';

export interface ComponentSpec {
  kind: ComponentKind;
  label: string;
  shortLabel: string;
  capacityRps: number; // Infinity for client / dns
  baseLatencyMs: number;
  monthlyCost: number;
  color: string;
}

/**
 * Exact per-instance specifications from Milestone 2 prompt & SIMULATION_SPEC.md.
 */
export const COMPONENT_SPECS: Record<ComponentKind, ComponentSpec> = {
  client: {
    kind: 'client',
    label: 'Client',
    shortLabel: 'Client',
    capacityRps: Number.POSITIVE_INFINITY,
    baseLatencyMs: 0,
    monthlyCost: 0,
    color: '#16a34a',
  },
  dns: {
    kind: 'dns',
    label: 'DNS',
    shortLabel: 'DNS',
    capacityRps: Number.POSITIVE_INFINITY,
    baseLatencyMs: 0,
    monthlyCost: 0,
    color: '#65a30d',
  },
  cdn: {
    kind: 'cdn',
    label: 'CDN',
    shortLabel: 'CDN',
    capacityRps: 50000,
    baseLatencyMs: 10,
    monthlyCost: 100,
    color: '#0284c7',
  },
  lb: {
    kind: 'lb',
    label: 'Load Balancer',
    shortLabel: 'LB',
    capacityRps: 50000,
    baseLatencyMs: 1,
    monthlyCost: 50,
    color: '#db2777',
  },
  app: {
    kind: 'app',
    label: 'App Server',
    shortLabel: 'App',
    capacityRps: 1000,
    baseLatencyMs: 20,
    monthlyCost: 100,
    color: '#d97706',
  },
  cache: {
    kind: 'cache',
    label: 'Cache',
    shortLabel: 'Cache',
    capacityRps: 20000,
    baseLatencyMs: 2,
    monthlyCost: 150,
    color: '#ea580c',
  },
  primary: {
    kind: 'primary',
    label: 'Primary DB',
    shortLabel: 'Primary',
    capacityRps: 2000,
    baseLatencyMs: 10,
    monthlyCost: 400,
    color: '#4f46e5',
  },
  replica: {
    kind: 'replica',
    label: 'Read Replica',
    shortLabel: 'Replica',
    capacityRps: 2000,
    baseLatencyMs: 10,
    monthlyCost: 300,
    color: '#7c3aed',
  },
  queue: {
    kind: 'queue',
    label: 'Queue',
    shortLabel: 'Queue',
    capacityRps: 20000,
    baseLatencyMs: 5,
    monthlyCost: 100,
    color: '#0d9488',
  },
  worker: {
    kind: 'worker',
    label: 'Worker',
    shortLabel: 'Worker',
    capacityRps: 200,
    baseLatencyMs: 50,
    monthlyCost: 80,
    color: '#0891b2',
  },
};

export const COMPONENT_ORDER: ComponentKind[] = [
  'client',
  'dns',
  'cdn',
  'lb',
  'app',
  'cache',
  'primary',
  'replica',
  'queue',
  'worker',
];

export interface SimNode {
  id: string;
  kind: ComponentKind;
  label: string;
  status: 'healthy' | 'dead';
  slowFactor: number; // 1 = normal, >1 = slowed down (multiplies base latency)
  capacityOverride?: number;
  baseLatencyOverride?: number;
  costOverride?: number;
  promotedFromReplica?: boolean;
}

export interface SimEdge {
  id: string;
  source: string;
  target: string;
  disabled?: boolean;
}

export interface SimConfig {
  dtSec: number; // Fixed timestep (seconds), independent of frame rate
  trafficRps: number;
  readRatio: number; // 0..1
  spikeMultiplier: number; // 1 = normal
  staticReadFraction: number; // 0.3 per spec
  cacheHitRate: number; // 0.8 per spec
  failoverDelaySec: number; // 10 per spec
  requestCoalescing?: boolean; // M3: cuts DB misses during cache miss by 80%
  syncReplication?: boolean; // M4: +10 ms write latency, 0 s replica lag, 0 lost writes
}

export const DEFAULT_SIM_CONFIG: SimConfig = {
  dtSec: 0.1,
  trafficRps: 2000,
  readRatio: 0.9,
  spikeMultiplier: 1,
  staticReadFraction: 0.3,
  cacheHitRate: 0.8,
  failoverDelaySec: 10,
  requestCoalescing: false,
  syncReplication: false,
};

export interface SimState {
  simTimeSec: number;
  nodes: SimNode[];
  edges: SimEdge[];
  queueBacklog: number;
  primaryDownSinceSec: number | null;
  promotedNodeId: string | null;
  lostWriteCount: number;
}

export interface NodeMetrics {
  nodeId: string;
  kind: ComponentKind;
  offeredRps: number;
  acceptedRps: number;
  rejectedRps: number;
  utilisation: number; // 0..1+ (raw offered/effectiveCapacity)
  stageLatencyMs: number;
  effectiveCapacity: number;
  effectiveBaseMs: number;
  connected: boolean;
}

export interface SimPathMetric {
  label: string;
  acceptedRps: number;
  latencyMs: number;
}

export interface SimMetrics {
  totalOfferedRps: number;
  totalAcceptedRps: number;
  totalErrorRps: number;
  errorRate: number; // 0..1
  avgLatencyMs: number; // traffic-weighted average (teaching approximation)
  monthlyCost: number;
  queueBacklog: number;
  replicaLagSec: number; // M4: 0.1 / (1 - min(util, 0.95)) when async, 0 when sync
  lostWritesTotal: number; // M4: cumulative acknowledged writes lost on async primary crash
  primaryFailoverRemainingSec: number | null;
  activeAppCount: number;
  totalHealthyAppCount: number;
  bypassedAppCount: number; // >0 when no LB is connected
  bottleneck: string;
  perNode: Record<string, NodeMetrics>;
  paths: SimPathMetric[];
}

export interface SimTickResult {
  state: SimState;
  metrics: SimMetrics;
}
