import { memo } from 'react'
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react'
import { Check, CircleSlash, X } from 'lucide-react'
import { AGENTS, type AgentId, type AgentState } from '../lib/agents'
import { cx } from '../lib/cx'

export type AgentNodeData = { role: AgentId; state: AgentState }
export type AgentFlowNode = Node<AgentNodeData, 'agent'>

const STATE_LABEL: Record<AgentState, string> = {
  idle: 'Waiting',
  active: 'Working',
  done: 'Done',
  skipped: 'Skipped',
  error: 'Failed',
  unreached: 'Not reached',
}

const FRAME: Record<AgentState, string> = {
  idle: 'border-line',
  active: 'border-accent/70 ring-[3px] ring-accent/10',
  done: 'border-line',
  skipped: 'border-dashed border-line-strong opacity-55',
  error: 'border-err/50 ring-[3px] ring-err/10',
  unreached: 'border-dashed border-line-strong opacity-55',
}

const ICON_BOX: Record<AgentState, string> = {
  idle: 'bg-sunken text-muted',
  active: 'bg-accent/10 text-accent',
  done: 'bg-ok/10 text-ok',
  skipped: 'bg-sunken text-faint',
  error: 'bg-err/10 text-err',
  unreached: 'bg-sunken text-faint',
}

const LABEL: Record<AgentState, string> = {
  idle: 'text-faint',
  active: 'text-accent',
  done: 'text-muted',
  skipped: 'text-faint',
  error: 'text-err',
  unreached: 'text-faint',
}

const handle = '!h-1.5 !w-1.5 !min-w-0 !border-0 !bg-line-strong'
// Side handles carry the feedback loops; they stay invisible.
const side = '!h-1 !w-1 !min-w-0 !border-0 !bg-transparent'

function AgentNode({ data }: NodeProps<AgentFlowNode>) {
  const { role, state } = data
  const agent = AGENTS[role]
  const Icon = state === 'done' ? Check : state === 'error' ? X : state === 'skipped' ? CircleSlash : agent.icon

  return (
    <div
      className={cx(
        'flex w-[184px] items-center gap-2.5 rounded-xl border bg-surface px-3 py-2.5 shadow-card transition-all duration-300',
        FRAME[state],
      )}
      aria-label={`${agent.label}: ${STATE_LABEL[state]}`}
    >
      <Handle id="t" type="target" position={Position.Top} className={handle} />
      <Handle id="r-in" type="target" position={Position.Right} className={side} />
      <Handle id="r-out" type="source" position={Position.Right} className={side} />
      <Handle id="l-in" type="target" position={Position.Left} className={side} />
      <Handle id="l-out" type="source" position={Position.Left} className={side} />
      <div className={cx('grid h-7 w-7 shrink-0 place-items-center rounded-lg', ICON_BOX[state])}>
        <Icon className="h-3.5 w-3.5" strokeWidth={state === 'done' ? 2.5 : 1.75} aria-hidden />
      </div>
      <div className="min-w-0 leading-tight">
        <div className="truncate text-[13px] font-medium text-ink">{agent.label}</div>
        <div className={cx('mt-0.5 flex items-center gap-1 text-[11px]', LABEL[state])}>
          {state === 'active' && <span className="h-1.5 w-1.5 animate-breathe rounded-full bg-accent" aria-hidden />}
          {STATE_LABEL[state]}
        </div>
      </div>
      <Handle id="b" type="source" position={Position.Bottom} className={handle} />
    </div>
  )
}

export default memo(AgentNode)
