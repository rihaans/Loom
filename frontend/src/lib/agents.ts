import {
  ClipboardList,
  Code2,
  DraftingCompass,
  FlaskConical,
  Rocket,
  ScanSearch,
  Server,
  type LucideIcon,
} from 'lucide-react'

/** Pipeline order — mirrors PIPELINE in src/loom/server/runner.py. */
export const PIPELINE = [
  'product_manager',
  'architect',
  'frontend_dev',
  'backend_dev',
  'code_reviewer',
  'qa_engineer',
  'devops_engineer',
] as const

export type AgentId = (typeof PIPELINE)[number]

export const AGENTS: Record<AgentId, { label: string; short: string; icon: LucideIcon }> = {
  product_manager: { label: 'Product Manager', short: 'PM', icon: ClipboardList },
  architect: { label: 'Architect', short: 'Architect', icon: DraftingCompass },
  frontend_dev: { label: 'Frontend Dev', short: 'Frontend', icon: Code2 },
  backend_dev: { label: 'Backend Dev', short: 'Backend', icon: Server },
  code_reviewer: { label: 'Code Reviewer', short: 'Reviewer', icon: ScanSearch },
  qa_engineer: { label: 'QA Engineer', short: 'QA', icon: FlaskConical },
  devops_engineer: { label: 'DevOps', short: 'DevOps', icon: Rocket },
}

/** Human label for any graph node, including internal ones. */
export function agentLabel(node: string | null | undefined): string {
  if (!node) return '—'
  if (node in AGENTS) return AGENTS[node as AgentId].label
  return node.replace(/_/g, ' ')
}

/** `unreached`: the build ended (failed, stopped) before this agent ran. */
export type AgentState = 'idle' | 'active' | 'done' | 'skipped' | 'error' | 'unreached'

export function agentState(
  agent: AgentId,
  run: {
    current_agent: string | null
    completed_agents: string[]
    skipped_agents: string[]
    failed_agent: string | null
    status: string
  },
): AgentState {
  if (run.failed_agent === agent && run.status === 'failed') return 'error'
  if (run.current_agent === agent) return 'active'
  if (run.completed_agents.includes(agent)) return 'done'
  if (run.skipped_agents.includes(agent)) return 'skipped'
  // A finished build has nothing still waiting to run.
  return run.status === 'pending' || run.status === 'running' ? 'idle' : 'unreached'
}
