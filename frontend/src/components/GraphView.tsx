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

// Top to bottom, so the pipeline reads like the page it sits on. Frontend and
// backend run side by side; loops route along the edges via side handles.
const COL = 116
const ROW = 92
const LAYOUT: Array<{ id: AgentId; x: number; y: number }> = [
  { id: 'product_manager', x: COL, y: 0 },
  { id: 'architect', x: COL, y: ROW },
  { id: 'frontend_dev', x: 0, y: ROW * 2 },
  { id: 'backend_dev', x: COL * 2, y: ROW * 2 },
  { id: 'code_reviewer', x: COL, y: ROW * 3 },
  { id: 'qa_engineer', x: COL, y: ROW * 4 },
  { id: 'devops_engineer', x: COL, y: ROW * 5 },
]

// Theme colours via CSS variables, so the graph follows light and dark mode.
const FLOW = 'rgb(var(--line-strong))'
const LOOP = 'rgb(var(--faint))'
const ACTIVE = 'rgb(var(--accent))'

const flow = (source: AgentId, target: AgentId): Edge => ({
  id: `${source}-${target}`,
  source,
  target,
  sourceHandle: 'b',
  targetHandle: 't',
  type: 'smoothstep',
  style: { stroke: FLOW, strokeWidth: 1.25 },
  markerEnd: { type: MarkerType.ArrowClosed, color: FLOW, width: 16, height: 16 },
})

/** A smoothstep edge with routing options (supported at runtime, untyped on `Edge`). */
type LoopEdge = Edge & { pathOptions?: { offset?: number; borderRadius?: number } }

const feedback = (
  source: AgentId,
  target: AgentId,
  label: string,
  side: 'l' | 'r',
  offset: number,
): LoopEdge => ({
  id: `${source}-${target}-loop`,
  source,
  target,
  sourceHandle: `${side}-out`,
  targetHandle: `${side}-in`,
  type: 'smoothstep',
  pathOptions: { offset, borderRadius: 10 },
  label,
  labelStyle: { fill: 'rgb(var(--muted))', fontSize: 10.5, fontWeight: 500, fontFamily: '"Instrument Sans", sans-serif' },
  // Inline, because React Flow's own stylesheet loads after ours.
  labelBgStyle: { fill: 'rgb(var(--surface))' },
  labelBgPadding: [4, 2],
  labelBgBorderRadius: 4,
  style: { stroke: LOOP, strokeWidth: 1, strokeDasharray: '4 4' },
  markerEnd: { type: MarkerType.ArrowClosed, color: LOOP, width: 14, height: 14 },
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
  feedback('code_reviewer', 'backend_dev', 'revise', 'r', 24),
  feedback('qa_engineer', 'backend_dev', 'tests fail', 'r', 56),
  feedback('code_reviewer', 'architect', 'escalate', 'l', 150),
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

  // The edge into the working agent is the one that lights up and moves.
  const edges = useMemo(
    () =>
      EDGES.map((e) => {
        const live = !e.id.endsWith('-loop') && e.target === run.current_agent
        return live
          ? {
              ...e,
              animated: true,
              style: { ...e.style, stroke: ACTIVE, strokeWidth: 1.5 },
              markerEnd: { type: MarkerType.ArrowClosed, color: ACTIVE, width: 16, height: 16 },
            }
          : e
      }),
    [run.current_agent],
  )

  return (
    <div className="card h-[560px] overflow-hidden" role="img" aria-label="Agent pipeline">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.12, maxZoom: 1 }}
        proOptions={{ hideAttribution: true }}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        panOnScroll={false}
        zoomOnScroll={false}
        preventScrolling={false}
      >
        <Background variant={BackgroundVariant.Dots} color="rgb(var(--line-strong))" gap={22} size={1} />
        <Controls showInteractive={false} position="bottom-right" />
      </ReactFlow>
    </div>
  )
}
