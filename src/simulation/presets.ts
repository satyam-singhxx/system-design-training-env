import type { SimNode, SimState } from './types';

export interface LayoutPosition {
  x: number;
  y: number;
}

export interface StarterPreset {
  state: SimState;
  positions: Record<string, LayoutPosition>;
}

export function createStarterPreset(): StarterPreset {
  const nodes: SimNode[] = [
    { id: 'client-1', kind: 'client', label: 'Client', status: 'healthy', slowFactor: 1 },
    { id: 'dns-1', kind: 'dns', label: 'DNS', status: 'healthy', slowFactor: 1 },
    { id: 'cdn-1', kind: 'cdn', label: 'CDN', status: 'healthy', slowFactor: 1 },
    { id: 'lb-1', kind: 'lb', label: 'Load Balancer', status: 'healthy', slowFactor: 1 },
    { id: 'app-1', kind: 'app', label: 'App Server 1', status: 'healthy', slowFactor: 1 },
    { id: 'app-2', kind: 'app', label: 'App Server 2', status: 'healthy', slowFactor: 1 },
    { id: 'cache-1', kind: 'cache', label: 'Cache', status: 'healthy', slowFactor: 1 },
    { id: 'primary-1', kind: 'primary', label: 'Primary DB', status: 'healthy', slowFactor: 1 },
    { id: 'replica-1', kind: 'replica', label: 'Read Replica', status: 'healthy', slowFactor: 1 },
  ];

  const edges = [
    { id: 'e-c-dns', source: 'client-1', target: 'dns-1' },
    { id: 'e-dns-cdn', source: 'dns-1', target: 'cdn-1' },
    { id: 'e-dns-lb', source: 'dns-1', target: 'lb-1' },
    { id: 'e-lb-app1', source: 'lb-1', target: 'app-1' },
    { id: 'e-lb-app2', source: 'lb-1', target: 'app-2' },
    { id: 'e-app1-cache', source: 'app-1', target: 'cache-1' },
    { id: 'e-app2-cache', source: 'app-2', target: 'cache-1' },
    { id: 'e-cache-pri', source: 'cache-1', target: 'primary-1' },
    { id: 'e-cache-rep', source: 'cache-1', target: 'replica-1' },
    { id: 'e-app1-pri', source: 'app-1', target: 'primary-1' },
    { id: 'e-app2-pri', source: 'app-2', target: 'primary-1' },
  ];

  const positions: Record<string, LayoutPosition> = {
    'client-1': { x: 20, y: 170 },
    'dns-1': { x: 200, y: 170 },
    'cdn-1': { x: 390, y: 40 },
    'lb-1': { x: 390, y: 210 },
    'app-1': { x: 580, y: 140 },
    'app-2': { x: 580, y: 290 },
    'cache-1': { x: 780, y: 140 },
    'primary-1': { x: 980, y: 120 },
    'replica-1': { x: 980, y: 280 },
  };

  return {
    state: {
      simTimeSec: 0,
      nodes,
      edges,
      queueBacklog: 0,
      primaryDownSinceSec: null,
      promotedNodeId: null,
      lostWriteCount: 0,
    },
    positions,
  };
}

/**
 * Cloud-native Kubernetes + Docker + Autoscaling reference preset showing
 * WAF -> API Gateway -> CDN/S3 + K8s Ingress -> K8s Pod (HPA autoscaling) + Docker -> Cache/DB/Queue.
 */
export function createCloudK8sPreset(): StarterPreset {
  const nodes: SimNode[] = [
    { id: 'client-1', kind: 'client', label: 'Client', status: 'healthy', slowFactor: 1 },
    { id: 'dns-1', kind: 'dns', label: 'DNS', status: 'healthy', slowFactor: 1 },
    { id: 'waf-1', kind: 'waf', label: 'WAF Shield', status: 'healthy', slowFactor: 1 },
    { id: 'cdn-1', kind: 'cdn', label: 'CDN', status: 'healthy', slowFactor: 1 },
    { id: 's3-1', kind: 'object_storage', label: 'Object Storage (S3)', status: 'healthy', slowFactor: 1 },
    { id: 'gw-1', kind: 'gateway', label: 'API Gateway', status: 'healthy', slowFactor: 1 },
    { id: 'ing-1', kind: 'ingress', label: 'K8s Ingress', status: 'healthy', slowFactor: 1 },
    {
      id: 'pod-1',
      kind: 'pod',
      label: 'API Pods',
      status: 'healthy',
      slowFactor: 1,
      replicas: 2,
      minReplicas: 1,
      maxReplicas: 8,
      autoscale: true,
    },
    {
      id: 'docker-1',
      kind: 'container',
      label: 'Docker Service',
      status: 'healthy',
      slowFactor: 1,
      replicas: 2,
      minReplicas: 1,
      maxReplicas: 6,
    },
    { id: 'hpa-1', kind: 'hpa', label: 'HPA Controller', status: 'healthy', slowFactor: 1 },
    { id: 'cache-1', kind: 'cache', label: 'Redis Cache', status: 'healthy', slowFactor: 1 },
    { id: 'primary-1', kind: 'primary', label: 'Primary DB', status: 'healthy', slowFactor: 1 },
    { id: 'replica-1', kind: 'replica', label: 'Read Replica', status: 'healthy', slowFactor: 1 },
    { id: 'queue-1', kind: 'queue', label: 'Queue', status: 'healthy', slowFactor: 1 },
    {
      id: 'worker-1',
      kind: 'worker',
      label: 'Workers',
      status: 'healthy',
      slowFactor: 1,
      replicas: 2,
      minReplicas: 1,
      maxReplicas: 10,
    },
  ];

  const edges = [
    { id: 'e-c-dns', source: 'client-1', target: 'dns-1' },
    { id: 'e-dns-waf', source: 'dns-1', target: 'waf-1' },
    { id: 'e-waf-cdn', source: 'waf-1', target: 'cdn-1' },
    { id: 'e-cdn-s3', source: 'cdn-1', target: 's3-1' },
    { id: 'e-waf-gw', source: 'waf-1', target: 'gw-1' },
    { id: 'e-gw-ing', source: 'gw-1', target: 'ing-1' },
    { id: 'e-ing-pod', source: 'ing-1', target: 'pod-1' },
    { id: 'e-ing-docker', source: 'ing-1', target: 'docker-1' },
    { id: 'e-hpa-pod', source: 'hpa-1', target: 'pod-1' },
    { id: 'e-hpa-docker', source: 'hpa-1', target: 'docker-1' },
    { id: 'e-pod-cache', source: 'pod-1', target: 'cache-1' },
    { id: 'e-docker-cache', source: 'docker-1', target: 'cache-1' },
    { id: 'e-cache-pri', source: 'cache-1', target: 'primary-1' },
    { id: 'e-cache-rep', source: 'cache-1', target: 'replica-1' },
    { id: 'e-pod-q', source: 'pod-1', target: 'queue-1' },
    { id: 'e-docker-q', source: 'docker-1', target: 'queue-1' },
    { id: 'e-q-w', source: 'queue-1', target: 'worker-1' },
    { id: 'e-w-pri', source: 'worker-1', target: 'primary-1' },
  ];

  const positions: Record<string, LayoutPosition> = {
    'client-1': { x: 20, y: 240 },
    'dns-1': { x: 195, y: 240 },
    'waf-1': { x: 375, y: 240 },
    'cdn-1': { x: 565, y: 60 },
    's3-1': { x: 770, y: 60 },
    'gw-1': { x: 565, y: 250 },
    'ing-1': { x: 755, y: 250 },
    'hpa-1': { x: 755, y: 460 },
    'pod-1': { x: 955, y: 195 },
    'docker-1': { x: 955, y: 345 },
    'cache-1': { x: 1165, y: 160 },
    'queue-1': { x: 1165, y: 350 },
    'worker-1': { x: 1365, y: 350 },
    'primary-1': { x: 1365, y: 110 },
    'replica-1': { x: 1365, y: 230 },
  };

  return {
    state: {
      simTimeSec: 0,
      nodes,
      edges,
      queueBacklog: 0,
      primaryDownSinceSec: null,
      promotedNodeId: null,
      lostWriteCount: 0,
    },
    positions,
  };
}
