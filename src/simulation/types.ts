export type ComponentKind =
  | 'client'
  | 'dns'
  | 'waf'
  | 'gateway'
  | 'cdn'
  | 'object_storage'
  | 'lb'
  | 'ingress'
  | 'app'
  | 'container'
  | 'pod'
  | 'hpa'
  | 'cache'
  | 'primary'
  | 'replica'
  | 'queue'
  | 'worker';

export type ComponentCategory = 'core' | 'k8s' | 'cloud';

export interface ComponentSpec {
  kind: ComponentKind;
  label: string;
  shortLabel: string;
  category: ComponentCategory;
  capacityRps: number; // Infinity for client / dns / hpa
  baseLatencyMs: number;
  monthlyCost: number;
  color: string;
  scalable?: boolean; // supports replicas + HPA autoscaling
}

/**
 * Exact per-instance specifications from Milestone 2 prompt & SIMULATION_SPEC.md.
 * Original 10 components are unchanged so Missions 1–5 proofs remain identical.
 */
export const COMPONENT_SPECS: Record<ComponentKind, ComponentSpec> = {
  client: {
    kind: 'client',
    label: 'Client',
    shortLabel: 'Client',
    category: 'core',
    capacityRps: Number.POSITIVE_INFINITY,
    baseLatencyMs: 0,
    monthlyCost: 0,
    color: '#16a34a',
  },
  dns: {
    kind: 'dns',
    label: 'DNS',
    shortLabel: 'DNS',
    category: 'core',
    capacityRps: Number.POSITIVE_INFINITY,
    baseLatencyMs: 0,
    monthlyCost: 0,
    color: '#65a30d',
  },
  waf: {
    kind: 'waf',
    label: 'WAF / DDoS Shield',
    shortLabel: 'WAF',
    category: 'cloud',
    capacityRps: 100000,
    baseLatencyMs: 3,
    monthlyCost: 60,
    color: '#e11d48',
  },
  gateway: {
    kind: 'gateway',
    label: 'API Gateway',
    shortLabel: 'API GW',
    category: 'cloud',
    capacityRps: 40000,
    baseLatencyMs: 4,
    monthlyCost: 90,
    color: '#9333ea',
  },
  cdn: {
    kind: 'cdn',
    label: 'CDN',
    shortLabel: 'CDN',
    category: 'core',
    capacityRps: 50000,
    baseLatencyMs: 10,
    monthlyCost: 100,
    color: '#0284c7',
  },
  object_storage: {
    kind: 'object_storage',
    label: 'Object Storage (S3)',
    shortLabel: 'S3',
    category: 'cloud',
    capacityRps: 60000,
    baseLatencyMs: 15,
    monthlyCost: 25,
    color: '#f59e0b',
  },
  lb: {
    kind: 'lb',
    label: 'Load Balancer',
    shortLabel: 'LB',
    category: 'core',
    capacityRps: 50000,
    baseLatencyMs: 1,
    monthlyCost: 50,
    color: '#db2777',
  },
  ingress: {
    kind: 'ingress',
    label: 'K8s Ingress',
    shortLabel: 'Ingress',
    category: 'k8s',
    capacityRps: 50000,
    baseLatencyMs: 2,
    monthlyCost: 40,
    color: '#2563eb',
  },
  app: {
    kind: 'app',
    label: 'App Server',
    shortLabel: 'App',
    category: 'core',
    capacityRps: 1000,
    baseLatencyMs: 20,
    monthlyCost: 100,
    color: '#d97706',
    scalable: true,
  },
  container: {
    kind: 'container',
    label: 'Docker Container',
    shortLabel: 'Docker',
    category: 'k8s',
    capacityRps: 1200,
    baseLatencyMs: 18,
    monthlyCost: 60,
    color: '#0ea5e9',
    scalable: true,
  },
  pod: {
    kind: 'pod',
    label: 'K8s Pod',
    shortLabel: 'K8s Pod',
    category: 'k8s',
    capacityRps: 1500,
    baseLatencyMs: 15,
    monthlyCost: 70,
    color: '#3b82f6',
    scalable: true,
  },
  hpa: {
    kind: 'hpa',
    label: 'Autoscaler (HPA)',
    shortLabel: 'HPA',
    category: 'k8s',
    capacityRps: Number.POSITIVE_INFINITY,
    baseLatencyMs: 0,
    monthlyCost: 20,
    color: '#14b8a6',
  },
  cache: {
    kind: 'cache',
    label: 'Cache',
    shortLabel: 'Cache',
    category: 'core',
    capacityRps: 20000,
    baseLatencyMs: 2,
    monthlyCost: 150,
    color: '#ea580c',
  },
  primary: {
    kind: 'primary',
    label: 'Primary DB',
    shortLabel: 'Primary',
    category: 'core',
    capacityRps: 2000,
    baseLatencyMs: 10,
    monthlyCost: 400,
    color: '#4f46e5',
  },
  replica: {
    kind: 'replica',
    label: 'Read Replica',
    shortLabel: 'Replica',
    category: 'core',
    capacityRps: 2000,
    baseLatencyMs: 10,
    monthlyCost: 300,
    color: '#7c3aed',
  },
  queue: {
    kind: 'queue',
    label: 'Queue',
    shortLabel: 'Queue',
    category: 'core',
    capacityRps: 20000,
    baseLatencyMs: 5,
    monthlyCost: 100,
    color: '#0d9488',
  },
  worker: {
    kind: 'worker',
    label: 'Worker',
    shortLabel: 'Worker',
    category: 'core',
    capacityRps: 200,
    baseLatencyMs: 50,
    monthlyCost: 80,
    color: '#0891b2',
    scalable: true,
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
  'container',
  'pod',
  'ingress',
  'hpa',
  'waf',
  'gateway',
  'object_storage',
];

export const COMPONENT_GROUPS: Array<{ id: ComponentCategory; label: string; kinds: ComponentKind[] }> = [
  {
    id: 'core',
    label: 'Core',
    kinds: ['client', 'dns', 'cdn', 'lb', 'app', 'cache', 'primary', 'replica', 'queue', 'worker'],
  },
  {
    id: 'k8s',
    label: 'Docker & K8s',
    kinds: ['container', 'pod', 'ingress', 'hpa'],
  },
  {
    id: 'cloud',
    label: 'Cloud & Edge',
    kinds: ['waf', 'gateway', 'object_storage'],
  },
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
  /** Number of identical replicas/pods inside this node (default 1). */
  replicas?: number;
  /** Minimum replica floor when autoscaling (default 1). */
  minReplicas?: number;
  /** Maximum replica ceiling when autoscaling (default 10). */
  maxReplicas?: number;
  /** Enable automatic horizontal scaling (true when toggled directly or targeted by an HPA node). */
  autoscale?: boolean;
  /** Last simulation timestamp (s) when this node autoscaled. */
  lastScaleAtSec?: number;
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
  replicas: number;
  autoscaled?: boolean;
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
