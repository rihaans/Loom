import { memo } from 'react'
import { Handle, Position, type NodeProps, type Node } from '@xyflow/react'
import { Check, CircleSlash, X } from 'lucide-react'
import { AGENTS, type AgentId, type AgentState } from '../lib/agents'

export type AgentNodeData = { role: AgentId; state: AgentState }
export type AgentFlowNode = Node<AgentNodeData, 'agent'>

// Monochrome, name-only identity (as in the terminal renderer): every agent
// shares the single champagne accent; state is carried by sage/rose, not hue.
const COLOR: Record<AgentState, string> = {
  idle: '#6a707a',
  active: '#c9b68c',
  done: '#8fb08a',
  skipped: '#454a53',
  error: '#c58a8a',
  unreached: '#454a53',
}

const STATE_LABEL: Record<AgentState, string> = {
  idle: 'waiting',
  active: 'working',
  done: 'done',
  skipped: 'skipped',
  error: 'failed',
  unreached: 'not reached',
}

function AgentNode({ data }: NodeProps<AgentFlowNode>) {
  const { role, state } = data
  const agent = AGENTS[role]
  const color = COLOR[state]
  const Icon =
    state === 'done' ? Check : state === 'error' ? X : state === 'skipped' ? CircleSlash : agent.icon
  const lit = state !== 'idle' && state !== 'skipped' && state !== 'unreached'

  return (
    <div
      className="relative min-w-[150px] rounded-xl border bg-surface-850/90 px-3.5 py-3 transition-all duration-300"
      style={{
        borderColor: lit ? color : '#2a2e36',
        boxShadow: state === 'active' ? `0 0 22px -6px ${color}` : '0 8px 24px -18px #000',
        opacity: state === 'skipped' || state === 'unreached' ? 0.55 : 1,
      }}
      aria-label={`${agent.label}: ${STATE_LABEL[state]}`}
    >
      <Handle type="target" position={Position.Left} className="!h-2 !w-2 !border-0 !bg-faint" />
      <div className="flex items-center gap-2.5">
        <div
          className="grid h-8 w-8 place-items-center rounded-lg"
          style={{
            backgroundColor: `${color}22`,
            color,
            boxShadow: state === 'active' ? `0 0 0 1px ${color}55 inset` : 'none',
          }}
        >
          <Icon className="h-4 w-4" aria-hidden />
        </div>
        <div className="leading-tight">
          <div className="font-mono text-sm font-semibold text-ink">{agent.label}</div>
          <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wide" style={{ color: lit ? color : '#6a707a' }}>
            {state === 'active' && (
              <span className="h-1.5 w-1.5 animate-glow-pulse rounded-full" style={{ backgroundColor: color }} />
            )}
            {STATE_LABEL[state]}
          </div>
        </div>
      </div>
      <Handle type="source" position={Position.Right} className="!h-2 !w-2 !border-0 !bg-faint" />
    </div>
  )
}

export default memo(AgentNode)
