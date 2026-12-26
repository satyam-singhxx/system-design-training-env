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
