import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  Controls,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Connection,
  type Edge,
  type OnNodesChange,
  type NodeMouseHandler,
  type EdgeMouseHandler,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  crashPrimary,
  getEffectiveBaseLatency,
  getEffectiveCapacity,
  getNodeMonthlyCost,
  stepSimulation,
} from '../simulation/engine';
import { createStarterPreset, type LayoutPosition } from '../simulation/presets';
import {
  COMPONENT_ORDER,
  COMPONENT_SPECS,
  DEFAULT_SIM_CONFIG,
  type ComponentKind,
  type SimConfig,
  type SimEdge,
  type SimNode,
  type SimState,
} from '../simulation/types';
import { SimNodeCard, type SimFlowNode } from './SimNodeCard';
import {
  clearPlaygroundDraft,
  loadPlaygroundDraft,
  savePlaygroundDraft,
} from '../lib/viewDrafts';

const NODE_TYPES = { simNode: SimNodeCard };

interface PlaygroundInnerProps {
  theme: 'light' | 'dark';
}

function PlaygroundInner({ theme }: PlaygroundInnerProps) {
  const { fitView } = useReactFlow();
  const initial = useMemo(() => loadPlaygroundDraft() ?? null, []);
  const starter = useMemo(() => createStarterPreset(), []);
  const [simState, setSimState] = useState<SimState>(() => initial?.simState ?? starter.state);
  const [positions, setPositions] = useState<Record<string, LayoutPosition>>(
    () => initial?.positions ?? starter.positions
  );
  const [config, setConfig] = useState<SimConfig>(() => initial?.config ?? DEFAULT_SIM_CONFIG);
  const [paused, setPaused] = useState<boolean>(() => initial?.paused ?? false);
  const [connectMode, setConnectMode] = useState(false);
  const [connectSourceId, setConnectSourceId] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const nextCounterRef = useRef(initial?.nextCounter ?? 20);

  // Persist playground layout & simulation state safely across hard refreshes.
  const latestPlaygroundRef = useRef({ simState, positions, config, paused });
  latestPlaygroundRef.current = { simState, positions, config, paused };
  const persistPlaygroundNow = useCallback(() => {
    savePlaygroundDraft({
      ...latestPlaygroundRef.current,
      nextCounter: nextCounterRef.current,
    });
  }, []);
  useEffect(() => {
    const id = window.setInterval(persistPlaygroundNow, 500);
    window.addEventListener('beforeunload', persistPlaygroundNow);
    window.addEventListener('pagehide', persistPlaygroundNow);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('beforeunload', persistPlaygroundNow);
      window.removeEventListener('pagehide', persistPlaygroundNow);
      persistPlaygroundNow();
    };
  }, [persistPlaygroundNow]);
  useEffect(() => {
    persistPlaygroundNow();
  }, [config, paused, positions, simState.nodes, simState.edges, persistPlaygroundNow]);

  // Run one initial tick synchronously for live metrics on first paint
  const latestTick = useMemo(() => stepSimulation(simState, config), [simState, config]);

  // Fixed-timestep simulation loop (independent of display frame rate)
  const configRef = useRef(config);
  configRef.current = config;

  useEffect(() => {
    if (paused) return;
    let rafId = 0;
    let lastTs = performance.now();
    let accumulator = 0;

    const loop = (now: number) => {
      const frameDeltaSec = Math.min(0.25, (now - lastTs) / 1000);
      lastTs = now;
      accumulator += frameDeltaSec;
      const dt = configRef.current.dtSec;
      let steps = 0;
      while (accumulator >= dt && steps < 5) {
        accumulator -= dt;
        steps += 1;
      }
      if (steps > 0) {
        setSimState((prev) => {
          let cur = prev;
          for (let i = 0; i < steps; i++) {
            cur = stepSimulation(cur, configRef.current).state;
          }
          return cur;
        });
      }
      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [paused]);

  const handleAddNode = useCallback(
    (kind: ComponentKind) => {
      nextCounterRef.current += 1;
      const id = `${kind}-${nextCounterRef.current}`;
      const spec = COMPONENT_SPECS[kind];
      const existingOfKind = simState.nodes.filter((n) => n.kind === kind).length;
      const newNode: SimNode = {
        id,
        kind,
        label: `${spec.shortLabel} ${existingOfKind + 1}`,
        status: 'healthy',
        slowFactor: 1,
      };
      const offset = (simState.nodes.length % 5) * 32;
      setSimState((prev) => ({ ...prev, nodes: [...prev.nodes, newNode] }));
      setPositions((prev) => ({
        ...prev,
        [id]: { x: 260 + offset, y: 380 + (offset % 64) },
      }));
      setSelectedNodeId(id);
      setSelectedEdgeId(null);
    },
    [simState.nodes]
  );

  const addEdgeBetween = useCallback((source: string, target: string) => {
    if (source === target) return;
    setSimState((prev) => {
      const exists = prev.edges.some((e) => e.source === source && e.target === target);
      if (exists) {
        return {
          ...prev,
          edges: prev.edges.map((e) =>
            e.source === source && e.target === target ? { ...e, disabled: false } : e
          ),
        };
      }
      const id = `e-${source}-${target}-${Date.now()}`;
      return { ...prev, edges: [...prev.edges, { id, source, target }] };
    });
  }, []);

  const handleConnect = useCallback(
    (conn: Connection) => {
      if (conn.source && conn.target) {
        addEdgeBetween(conn.source, conn.target);
      }
    },
    [addEdgeBetween]
  );

  const handleNodesChange: OnNodesChange<SimFlowNode> = useCallback((changes) => {
    setPositions((prev) => {
      let next = prev;
      for (const ch of changes.toArray()) {
        if (ch.type === 'position' && ch.position) {
          if (next === prev) next = { ...prev };
          next[ch.id] = { x: ch.position.x, y: ch.position.y };
        }
      }
      return next;
    });
  }, []);

  const handleNodeClick: NodeMouseHandler<SimFlowNode> = useCallback(
    (_event, node) => {
      if (connectMode) {
        if (!connectSourceId) {
          setConnectSourceId(node.id);
        } else if (connectSourceId === node.id) {
          setConnectSourceId(null);
        } else {
          addEdgeBetween(connectSourceId, node.id);
          setConnectSourceId(null);
          setConnectMode(false);
        }
        return;
      }
      setSelectedNodeId(node.id);
      setSelectedEdgeId(null);
    },
    [connectMode, connectSourceId, addEdgeBetween]
  );

  const handleEdgeClick: EdgeMouseHandler = useCallback((_event, edge) => {
    setSelectedEdgeId(edge.id);
    setSelectedNodeId(null);
  }, []);

  const updateNode = useCallback((id: string, patch: Partial<SimNode>) => {
    setSimState((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)),
    }));
  }, []);

  const deleteNode = useCallback((id: string) => {
    setSimState((prev) => ({
      ...prev,
      nodes: prev.nodes.filter((n) => n.id !== id),
      edges: prev.edges.filter((e) => e.source !== id && e.target !== id),
    }));
    setSelectedNodeId((cur) => (cur === id ? null : cur));
  }, []);

  const disconnectNode = useCallback((id: string) => {
    setSimState((prev) => ({
      ...prev,
      edges: prev.edges.filter((e) => e.source !== id && e.target !== id),
    }));
  }, []);

  const deleteEdge = useCallback((edgeId: string) => {
    setSimState((prev) => ({
      ...prev,
      edges: prev.edges.filter((e) => e.id !== edgeId),
    }));
    setSelectedEdgeId((cur) => (cur === edgeId ? null : cur));
  }, []);

  const toggleEdgeDisabled = useCallback((edgeId: string) => {
    setSimState((prev) => ({
      ...prev,
      edges: prev.edges.map((e) => (e.id === edgeId ? { ...e, disabled: !e.disabled } : e)),
    }));
  }, []);

  // Keyboard shortcuts: Delete/Backspace removes selected node/edge when not typing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT';
      if (typing) return;
      if (e.key === 'Escape') {
        setConnectMode(false);
        setConnectSourceId(null);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedNodeId) {
          e.preventDefault();
          deleteNode(selectedNodeId);
        } else if (selectedEdgeId) {
          e.preventDefault();
          deleteEdge(selectedEdgeId);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedNodeId, selectedEdgeId, deleteNode, deleteEdge]);

  const handleReset = useCallback(() => {
    clearPlaygroundDraft();
    const preset = createStarterPreset();
    setSimState(preset.state);
    setPositions(preset.positions);
    setConfig(DEFAULT_SIM_CONFIG);
    setPaused(false);
    setConnectMode(false);
    setConnectSourceId(null);
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    window.setTimeout(() => fitView({ padding: 0.16 }), 40);
  }, [fitView]);

  const handleStepOnce = useCallback(() => {
    setSimState((prev) => stepSimulation(prev, config).state);
  }, [config]);

  const flowNodes: SimFlowNode[] = useMemo(
    () =>
      simState.nodes.map((n) => {
        const nodeData: SimFlowNode['data'] = {
          label: n.label,
          kind: n.kind,
          status: n.status,
          slowFactor: n.slowFactor,
          monthlyCost: getNodeMonthlyCost(n),
          isConnectSource: connectSourceId === n.id,
        };
        if (n.promotedFromReplica !== undefined) {
          nodeData.promotedFromReplica = n.promotedFromReplica;
        }
        const m = latestTick.metrics.perNode[n.id];
        if (m !== undefined) {
          nodeData.metric = m;
        }
        return {
          id: n.id,
          type: 'simNode',
          position: positions[n.id] ?? { x: 200, y: 200 },
          selected: selectedNodeId === n.id,
          data: nodeData,
        };
      }),
    [simState.nodes, positions, selectedNodeId, connectSourceId, latestTick.metrics.perNode]
  );

  const flowEdges: Edge[] = useMemo(
    () =>
      simState.edges.map((e: SimEdge) => {
        const srcMetric = latestTick.metrics.perNode[e.source];
        const active = !e.disabled && (srcMetric?.acceptedRps ?? 0) > 0;
        const selected = selectedEdgeId === e.id;
        return {
          id: e.id,
          source: e.source,
          target: e.target,
          animated: active && !paused,
          selected,
          style: {
            stroke: e.disabled
              ? '#94a3b8'
              : selected
                ? '#2563eb'
                : active
                  ? theme === 'dark'
                    ? '#60a5fa'
                    : '#1d4ed8'
                  : theme === 'dark'
                    ? '#475569'
                    : '#94a3b8',
            strokeWidth: selected ? 3 : 2,
            strokeDasharray: e.disabled ? '6 5' : undefined,
          },
        };
      }),
    [simState.edges, latestTick.metrics.perNode, selectedEdgeId, paused, theme]
  );

  const selectedNode = simState.nodes.find((n) => n.id === selectedNodeId) ?? null;
  const selectedNodeMetric = selectedNode ? latestTick.metrics.perNode[selectedNode.id] : undefined;
  const selectedEdge = simState.edges.find((e) => e.id === selectedEdgeId) ?? null;

  const { metrics } = latestTick;
  const bottleneckTone =
    metrics.primaryFailoverRemainingSec !== null || metrics.errorRate >= 0.01
      ? 'err'
      : metrics.bottleneck.includes('hot') || metrics.bottleneck.includes('idle') || metrics.queueBacklog > 1
        ? 'warn'
        : 'ok';

  return (
    <div className="pg-wrap">
      <section className="panel">
        <div className="panel-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <span className="layer-chip exercise">Exercises</span>
              <span className="badge neutral">Deterministic Fixed-Timestep ({config.dtSec}s)</span>
            </div>
            <h2 className="panel-title">Architecture Playground</h2>
            <p className="panel-sub">
              Teaching approximation: stage latency = <span className="mono">base / (1 − min(util, 0.95))</span>,
              reporting traffic-weighted average across paths.
            </p>
          </div>
          <div className="btn-row">
            <button
              type="button"
              className={`btn${config.spikeMultiplier > 1 ? ' danger-solid' : ''}`}
              aria-pressed={config.spikeMultiplier > 1}
              onClick={() =>
                setConfig((c) => ({ ...c, spikeMultiplier: c.spikeMultiplier > 1 ? 1 : 3 }))
              }
            >
              {config.spikeMultiplier > 1 ? 'Stop Spike (3×)' : 'Spike (3×)'}
            </button>
            <button
              type="button"
              className={`btn${paused ? ' primary' : ''}`}
              aria-pressed={paused}
              onClick={() => {
                const nextPaused = !paused;
                latestPlaygroundRef.current = {
                  ...latestPlaygroundRef.current,
                  paused: nextPaused,
                };
                savePlaygroundDraft({
                  ...latestPlaygroundRef.current,
                  nextCounter: nextCounterRef.current,
                });
                setPaused(nextPaused);
              }}
            >
              {paused ? 'Resume' : 'Pause'}
            </button>
            {paused && (
              <button type="button" className="btn" onClick={handleStepOnce}>
                Step +{config.dtSec}s
              </button>
            )}
            <button type="button" className="btn" onClick={handleReset}>
              Reset
            </button>
          </div>
        </div>

        <div className="pg-controls">
          <label className="pg-slider-group">
            <div className="pg-slider-head">
              <span>Traffic</span>
              <span className="mono">
                {Math.round(config.trafficRps * config.spikeMultiplier).toLocaleString()} req/s
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={20000}
              step={200}
              value={config.trafficRps}
              aria-label="Traffic requests per second"
              onChange={(e) => setConfig((c) => ({ ...c, trafficRps: Number(e.target.value) }))}
            />
          </label>

          <label className="pg-slider-group">
            <div className="pg-slider-head">
              <span>Read Ratio</span>
              <span className="mono">{Math.round(config.readRatio * 100)}% reads</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round(config.readRatio * 100)}
              aria-label="Read ratio percentage"
              onChange={(e) =>
                setConfig((c) => ({ ...c, readRatio: Number(e.target.value) / 100 }))
              }
            />
          </label>

          <div className="pg-clock mono">
            t = {simState.simTimeSec.toFixed(1)} s
          </div>
        </div>

        <div className="pg-toggles">
          <label className="toggle-row">
            <input
              type="checkbox"
              checked={Boolean(config.requestCoalescing)}
              onChange={(e) =>
                setConfig((c) => ({ ...c, requestCoalescing: e.target.checked }))
              }
            />
            <span>Request coalescing (−80% DB misses)</span>
          </label>
          <label className="toggle-row">
            <input
              type="checkbox"
              checked={Boolean(config.syncReplication)}
              onChange={(e) =>
                setConfig((c) => ({ ...c, syncReplication: e.target.checked }))
              }
            />
            <span>Sync replication (+10 ms writes, 0 s lag)</span>
          </label>
          <span className="mono" style={{ fontSize: 12, color: 'var(--ink-secondary)', marginLeft: 'auto' }}>
            Replica lag: {metrics.replicaLagSec.toFixed(2)} s
            {metrics.lostWritesTotal > 0 ? ` · Lost writes: ${metrics.lostWritesTotal}` : ''}
          </span>
        </div>

        <div className="pg-metrics">
          <div className="pg-kpi">
            <div className="kpi-label">Throughput</div>
            <div className="pg-kpi-val mono">
              {Math.round(metrics.totalAcceptedRps).toLocaleString()}{' '}
              <span className="kpi-denom">/ {Math.round(metrics.totalOfferedRps).toLocaleString()}</span>
            </div>
          </div>
          <div className="pg-kpi">
            <div className="kpi-label">Avg Latency</div>
            <div className="pg-kpi-val mono">{metrics.avgLatencyMs.toFixed(1)} ms</div>
          </div>
          <div className="pg-kpi">
            <div className="kpi-label">Error Rate</div>
            <div className={`pg-kpi-val mono${metrics.errorRate >= 0.01 ? ' sim-err-text' : ''}`}>
              {(metrics.errorRate * 100).toFixed(1)}%
            </div>
          </div>
          <div className="pg-kpi">
            <div className="kpi-label">Queue Backlog</div>
            <div className="pg-kpi-val mono">{Math.round(metrics.queueBacklog).toLocaleString()}</div>
          </div>
          <div className="pg-kpi">
            <div className="kpi-label">Monthly Cost</div>
            <div className="pg-kpi-val mono">${metrics.monthlyCost.toLocaleString()}</div>
          </div>
        </div>

        <div className={`pg-bottleneck ${bottleneckTone}`} role="status">
          <strong>Bottleneck:</strong> {metrics.bottleneck}
        </div>
      </section>

      <section className="panel">
        <div className="pg-palette" role="toolbar" aria-label="Add infrastructure components">
          <span className="detail-item-label" style={{ marginRight: 4 }}>
            Add:
          </span>
          {COMPONENT_ORDER.map((kind) => {
            const spec = COMPONENT_SPECS[kind];
            return (
              <button
                key={kind}
                type="button"
                className="pg-add-btn"
                onClick={() => handleAddNode(kind)}
                title={`Add ${spec.label} (cap ${
                  Number.isFinite(spec.capacityRps) ? `${spec.capacityRps}/s` : '∞'
                }, base ${spec.baseLatencyMs}ms, $${spec.monthlyCost}/mo)`}
              >
                <span className="pg-swatch" style={{ background: spec.color }} aria-hidden="true" />
                {spec.shortLabel}
              </button>
            );
          })}
          <button
            type="button"
            className={`btn${connectMode ? ' primary' : ''}`}
            aria-pressed={connectMode}
            style={{ marginLeft: 'auto', height: 30, fontSize: 12 }}
            onClick={() => {
              setConnectMode((m) => !m);
              setConnectSourceId(null);
            }}
          >
            {connectMode
              ? connectSourceId
                ? 'Tap target node…'
                : 'Tap source node…'
              : 'Connect Mode'}
          </button>
        </div>

        <div className={`pg-stage${selectedNode || selectedEdge ? ' has-inspector' : ''}`}>
          <div className="pg-canvas" data-color-mode={theme}>
            <ReactFlow
              nodes={flowNodes}
              edges={flowEdges}
              nodeTypes={NODE_TYPES}
              onNodesChange={handleNodesChange}
              onConnect={handleConnect}
              onNodeClick={handleNodeClick}
              onEdgeClick={handleEdgeClick}
              onPaneClick={() => {
                setSelectedNodeId(null);
                setSelectedEdgeId(null);
                if (connectMode) setConnectSourceId(null);
              }}
              fitView
              fitViewOptions={{ padding: 0.16 }}
              zoomOnPinch
              minZoom={0.25}
              maxZoom={2}
            >
              <Background gap={18} size={1} />
              <Controls showInteractive={false} />
            </ReactFlow>
          </div>

          {(selectedNode || selectedEdge) && (
            <aside className="pg-inspector" aria-label="Component configuration">
              {selectedNode && selectedNodeMetric && (
                <>
                  <div className="detail-top">
                    <div>
                      <div className="detail-item-label">
                        {COMPONENT_SPECS[selectedNode.kind].label}
                      </div>
                      <h3 style={{ margin: '2px 0 0', fontSize: 15 }}>{selectedNode.label}</h3>
                    </div>
                    <button
                      type="button"
                      className="btn"
                      style={{ height: 30 }}
                      onClick={() => setSelectedNodeId(null)}
                    >
                      Close
                    </button>
                  </div>

                  <div className="pg-ins-metrics mono">
                    <div>Offered: {Math.round(selectedNodeMetric.offeredRps)} req/s</div>
                    <div>Accepted: {Math.round(selectedNodeMetric.acceptedRps)} req/s</div>
                    <div>Rejected: {Math.round(selectedNodeMetric.rejectedRps)} req/s</div>
                    <div>
                      Util:{' '}
                      {Number.isFinite(selectedNodeMetric.effectiveCapacity)
                        ? `${Math.round(selectedNodeMetric.utilisation * 100)}%`
                        : '∞'}
                    </div>
                    <div>Stage Lat: {selectedNodeMetric.stageLatencyMs.toFixed(1)} ms</div>
                    <div>Cost: ${getNodeMonthlyCost(selectedNode)}/mo</div>
                  </div>

                  <div className="btn-row" style={{ marginTop: 10 }}>
                    <button
                      type="button"
                      className={`btn${selectedNode.status === 'dead' ? ' primary' : ' danger'}`}
                      onClick={() => {
                        if (selectedNode.status === 'healthy' && selectedNode.kind === 'primary') {
                          setSimState((prev) => crashPrimary(prev, selectedNode.id, metrics, config));
                        } else {
                          updateNode(selectedNode.id, {
                            status: selectedNode.status === 'dead' ? 'healthy' : 'dead',
                          });
                        }
                      }}
                    >
                      {selectedNode.status === 'dead' ? 'Revive' : 'Kill'}
                    </button>
                    <button
                      type="button"
                      className={`btn${selectedNode.slowFactor > 1 ? ' primary' : ''}`}
                      onClick={() =>
                        updateNode(selectedNode.id, {
                          slowFactor: selectedNode.slowFactor > 1 ? 1 : 3,
                        })
                      }
                    >
                      {selectedNode.slowFactor > 1 ? 'Normal Speed' : 'Slow Down (3×)'}
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => disconnectNode(selectedNode.id)}
                    >
                      Disconnect
                    </button>
                    <button
                      type="button"
                      className="btn danger"
                      onClick={() => deleteNode(selectedNode.id)}
                    >
                      Delete
                    </button>
                  </div>

                  <div className="pg-ins-fields">
                    <label className="field-block">
                      <span className="detail-item-label">Label</span>
                      <input
                        type="text"
                        className="input"
                        style={{ minWidth: 0, width: '100%' }}
                        value={selectedNode.label}
                        onChange={(e) => updateNode(selectedNode.id, { label: e.target.value })}
                      />
                    </label>
                    {selectedNode.kind !== 'client' && selectedNode.kind !== 'dns' && (
                      <>
                        <label className="field-block">
                          <span className="detail-item-label">Capacity (req/s)</span>
                          <input
                            type="number"
                            min={1}
                            className="input"
                            style={{ minWidth: 0, width: '100%' }}
                            value={getEffectiveCapacity(selectedNode)}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              if (Number.isFinite(v) && v > 0) {
                                updateNode(selectedNode.id, { capacityOverride: v });
                              }
                            }}
                          />
                        </label>
                        <label className="field-block">
                          <span className="detail-item-label">Base Latency (ms)</span>
                          <input
                            type="number"
                            min={0}
                            className="input"
                            style={{ minWidth: 0, width: '100%' }}
                            value={
                              selectedNode.baseLatencyOverride ??
                              COMPONENT_SPECS[selectedNode.kind].baseLatencyMs
                            }
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              if (Number.isFinite(v) && v >= 0) {
                                updateNode(selectedNode.id, { baseLatencyOverride: v });
                              }
                            }}
                          />
                        </label>
                      </>
                    )}
                    <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                      Effective base latency: {getEffectiveBaseLatency(selectedNode)} ms
                    </div>
                  </div>
                </>
              )}

              {selectedEdge && (
                <>
                  <div className="detail-top">
                    <div>
                      <div className="detail-item-label">Connection</div>
                      <h3 className="mono" style={{ margin: '2px 0 0', fontSize: 13 }}>
                        {selectedEdge.source} → {selectedEdge.target}
                      </h3>
                    </div>
                    <button
                      type="button"
                      className="btn"
                      style={{ height: 30 }}
                      onClick={() => setSelectedEdgeId(null)}
                    >
                      Close
                    </button>
                  </div>
                  <div className="btn-row">
                    <button
                      type="button"
                      className="btn"
                      onClick={() => toggleEdgeDisabled(selectedEdge.id)}
                    >
                      {selectedEdge.disabled ? 'Reconnect' : 'Disconnect'}
                    </button>
                    <button
                      type="button"
                      className="btn danger"
                      onClick={() => deleteEdge(selectedEdge.id)}
                    >
                      Delete Edge
                    </button>
                  </div>
                </>
              )}
            </aside>
          )}
        </div>
      </section>
    </div>
  );
}

export function PlaygroundView({ theme }: PlaygroundInnerProps) {
  return (
    <ReactFlowProvider>
      <PlaygroundInner theme={theme} />
    </ReactFlowProvider>
  );
}
