import { useEffect, useMemo } from 'react'
import {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  ReactFlow,
  useNodesState,
  type Edge,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import AgentNode, { type AgentFlowNode } from './AgentNode'
import { agentState, type AgentId } from '../lib/agents'
import type { RunSnapshot } from '../lib/types'

const nodeTypes = { agent: AgentNode }

const LAYOUT: Array<{ id: AgentId; x: number; y: number }> = [
  { id: 'product_manager', x: 0, y: 120 },
  { id: 'architect', x: 210, y: 120 },
  { id: 'frontend_dev', x: 420, y: 10 },
  { id: 'backend_dev', x: 420, y: 230 },
  { id: 'code_reviewer', x: 630, y: 120 },
  { id: 'qa_engineer', x: 840, y: 120 },
  { id: 'devops_engineer', x: 1050, y: 120 },
]

// Champagne for the forward flow; muted amber for the feedback loops.
const FLOW = '#c9b68c'
const LOOP = '#cbae74'

const flow = (source: AgentId, target: AgentId): Edge => ({
  id: `${source}-${target}`,
  source,
  target,
  type: 'smoothstep',
  style: { stroke: FLOW, strokeWidth: 1.4, opacity: 0.5 },
  markerEnd: { type: MarkerType.ArrowClosed, color: FLOW },
})

const feedback = (source: AgentId, target: AgentId, label: string): Edge => ({
  id: `${source}-${target}-loop`,
  source,
  target,
  type: 'smoothstep',
  label,
  labelStyle: { fill: LOOP, fontSize: 10, fontWeight: 600, fontFamily: 'JetBrains Mono, monospace' },
  labelBgStyle: { fill: '#0f1420', opacity: 0.85 },
  style: { stroke: LOOP, strokeWidth: 1.3, strokeDasharray: '5 4', opacity: 0.55 },
  markerEnd: { type: MarkerType.ArrowClosed, color: LOOP },
})

const EDGES: Edge[] = [
  flow('product_manager', 'architect'),
  flow('architect', 'frontend_dev'),
  flow('architect', 'backend_dev'),
  flow('frontend_dev', 'code_reviewer'),
  flow('backend_dev', 'code_reviewer'),
  flow('code_reviewer', 'qa_engineer'),
  flow('qa_engineer', 'devops_engineer'),
  // generator–critic feedback loops
  feedback('code_reviewer', 'backend_dev', 'revise'),
  feedback('code_reviewer', 'architect', 'escalate'),
  feedback('qa_engineer', 'backend_dev', 'tests fail'),
]

type GraphRun = Pick<
  RunSnapshot,
  'current_agent' | 'completed_agents' | 'skipped_agents' | 'failed_agent' | 'status'
>

const INITIAL_NODES: AgentFlowNode[] = LAYOUT.map(({ id, x, y }) => ({
  id,
  type: 'agent',
  position: { x, y },
  data: { role: id, state: 'idle' },
  draggable: false,
  connectable: false,
}))

export default function GraphView({ run }: { run: GraphRun }) {
  // Controlled nodes *with* onNodesChange: React Flow writes each node's
  // measured size back through it. Rebuilding node objects without that
  // drops the measurement, and React Flow hides unmeasured nodes - which is
  // how agents used to vanish from the graph mid-build.
  const [nodes, setNodes, onNodesChange] = useNodesState(INITIAL_NODES)

  const states = LAYOUT.map(({ id }) => agentState(id, run)).join(',')
  useEffect(() => {
    const next = states.split(',')
    setNodes((current) =>
      current.map((node, i) =>
        node.data.state === next[i]
          ? node
          : { ...node, data: { ...node.data, state: next[i] as AgentFlowNode['data']['state'] } },
      ),
    )
  }, [states, setNodes])

  // The edge into the working agent is the one that animates.
  const edges = useMemo(
    () => EDGES.map((e) => ({ ...e, animated: !e.id.endsWith('-loop') && e.target === run.current_agent })),
    [run.current_agent],
  )

  return (
    <div className="h-[440px] overflow-hidden rounded-xl border border-line bg-surface-950/60" role="img" aria-label="Agent pipeline">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.08 }}
        proOptions={{ hideAttribution: true }}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        panOnScroll={false}
        zoomOnScroll={false}
        preventScrolling={false}
      >
        <Background variant={BackgroundVariant.Dots} color="#2a2e36" gap={20} size={1} />
        <Controls showInteractive={false} className="!border-line" />
      </ReactFlow>
    </div>
  )
}
