import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { COMPONENT_SPECS, type ComponentKind, type NodeMetrics } from '../simulation/types';

export interface SimFlowNodeData extends Record<string, unknown> {
  label: string;
  kind: ComponentKind;
  status: 'healthy' | 'dead';
  slowFactor: number;
  monthlyCost: number;
  promotedFromReplica?: boolean;
  replicas?: number;
  autoscale?: boolean;
  metric?: NodeMetrics;
  isConnectSource?: boolean;
  isConnectTargetHint?: boolean;
}

export type SimFlowNode = Node<SimFlowNodeData, 'simNode'>;

export function SimNodeCard({ data, selected }: NodeProps<SimFlowNode>) {
  const spec = COMPONENT_SPECS[data.kind];
  const m = data.metric;
  const isDead = data.status === 'dead';
  const util = m?.utilisation ?? 0;
  const utilPct = Math.round(util * 100);
  const utilTone = isDead
    ? 'dead'
    : util >= 0.95 || (m?.rejectedRps ?? 0) > 0.5
      ? 'err'
      : util >= 0.7
        ? 'warn'
        : 'ok';

  return (
    <div
      className={`sim-node${selected ? ' selected' : ''}${isDead ? ' dead' : ''}${
        data.isConnectSource ? ' connect-src' : ''
      }${data.isConnectTargetHint ? ' connect-target-hint' : ''}`}
      style={{ borderLeftColor: isDead ? '#b42318' : spec.color }}
    >
      {data.kind !== 'client' && (
        <Handle
          type="target"
          position={Position.Left}
          className="sim-handle"
          aria-label={`Input to ${data.label}`}
          title="Drop connection here"
        />
      )}

      <div className="sim-node-head">
        <span className="sim-node-title" title={data.label}>{data.label}</span>
        <span className="sim-node-cost">${data.monthlyCost}</span>
      </div>

      <div className="sim-node-badges">
        {isDead && <span className="badge err">DEAD</span>}
        {!isDead && spec.category === 'k8s' && (
          <span className="badge info">{data.kind === 'container' ? 'DOCKER' : 'K8S'}</span>
        )}
        {!isDead && spec.category === 'cloud' && (
          <span className="badge neutral">CLOUD</span>
        )}
        {!isDead && spec.scalable && (data.replicas ?? 1) > 1 && (
          <span className="badge ok">×{data.replicas}</span>
        )}
        {!isDead && data.autoscale && (
          <span className="badge info">HPA</span>
        )}
        {!isDead && data.slowFactor > 1 && <span className="badge warn">SLOW {data.slowFactor}×</span>}
        {!isDead && data.promotedFromReplica && <span className="badge info">PROMOTED</span>}
        {!isDead && m && !m.connected && data.kind !== 'client' && (
          <span className="badge neutral">UNCONNECTED</span>
        )}
      </div>

      <div className="sim-node-stats mono">
        <span>
          {data.kind === 'hpa'
            ? m?.connected
              ? 'Watching load'
              : 'Link to Pod/App'
            : `${m ? Math.round(m.offeredRps).toLocaleString() : 0} req/s`}
        </span>
        <span>
          {m && Number.isFinite(m.effectiveCapacity) ? `${utilPct}%` : '∞'}
        </span>
      </div>

      {!isDead && m && Number.isFinite(m.effectiveCapacity) && (
        <div className="sim-util-track" aria-hidden="true">
          <div
            className={`sim-util-fill ${utilTone}`}
            style={{ width: `${Math.min(100, utilPct)}%` }}
          />
        </div>
      )}

      <div className="sim-node-foot mono">
        <span>
          {isDead
            ? 'offline'
            : data.kind === 'hpa'
              ? 'target 30–70%'
              : `${(m?.stageLatencyMs ?? spec.baseLatencyMs).toFixed(1)} ms`}
        </span>
        {(m?.rejectedRps ?? 0) > 0.5 && (
          <span className="sim-err-text">-{Math.round(m!.rejectedRps)}/s</span>
        )}
      </div>

      <Handle
        type="source"
        position={Position.Right}
        className="sim-handle"
        aria-label={`Output from ${data.label}`}
        title="Drag to connect"
      />
    </div>
  );
}
