/**
 * Wire types for the Loom API. These mirror `src/loom/server/models.py` and the
 * state models in `src/loom/state/models.py` — keep them in step.
 */

export type RunState =
  | 'pending'
  | 'running'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'interrupted'

/**
 * How much a cost figure can be trusted.
 * - priced: the model is in a price table; the figure is real.
 * - free: a local provider; $0 is the true cost.
 * - unknown: a paid model with no known price; the figure is NOT a cost.
 */
export type CostStatus = 'priced' | 'free' | 'unknown'

export type ArtifactType = 'prd' | 'architecture' | 'code' | 'review' | 'tests' | 'devops'

/** Figures the server sends on every status change, and inside RunStatus. */
export interface RunSnapshot {
  status: RunState
  progress: number
  current_agent: string | null
  completed_agents: string[]
  skipped_agents: string[]
  failed_agent: string | null
  total_tokens: number
  total_cost_usd: number
  cost_status: CostStatus
  /** null: QA produced no report. false: results were stubbed, not run. */
  tests_verified: boolean | null
  available_artifacts: ArtifactType[]
  error: string | null
}

export interface RunStatus extends RunSnapshot {
  run_id: string
  thread_id: string | null
  description: string
  started_at: string
  completed_at: string | null
  duration_seconds: number | null
  model: string | null
  /** false for a run read back from history: its artifacts are gone. */
  live: boolean
}

export interface RunSummary {
  run_id: string
  description: string
  status: RunState
  started_at: string
  duration_seconds: number | null
  total_tokens: number
  total_cost_usd: number
  cost_status: CostStatus
  model: string | null
  tests_verified: boolean | null
  error: string | null
}

export interface BuildRequest {
  description: string
  interactive?: boolean
  model?: string
}

export interface BuildResponse {
  run_id: string
  thread_id: string
  status: string
  message: string
}

export interface Health {
  status: string
  version?: string
  timestamp: string
}

// ---------------------------------------------------------------------------
// Live stream
// ---------------------------------------------------------------------------

export type StreamEventType =
  | 'graph_start'
  | 'graph_end'
  | 'node_start'
  | 'node_end'
  | 'llm_start'
  | 'llm_token'
  | 'llm_end'
  | 'state_update'
  | 'error'

export interface StreamEventData {
  event_type: StreamEventType
  node: string | null
  agent: string | null
  token: string | null
  error: string | null
  model?: string | null
}

export type StreamMessage =
  | { type: 'status'; data: RunSnapshot; timestamp: string }
  | { type: 'event'; data: StreamEventData; timestamp: string }
  | { type: 'complete'; data: { status: RunState; error: string | null }; timestamp: string }
  | { type: 'heartbeat'; timestamp: string }

// ---------------------------------------------------------------------------
// Artifacts
// ---------------------------------------------------------------------------

export interface UserStory {
  id: string
  role: string
  goal: string
  benefit: string
  acceptance_criteria: string[]
  priority: string
}

export interface DataEntity {
  name: string
  description: string
  fields: Record<string, string>
}

export interface PRD {
  project_name: string
  project_slug: string
  project_type: string
  one_liner: string
  target_users: string[]
  user_stories: UserStory[]
  data_entities: DataEntity[]
  must_have_features: string[]
  nice_to_have_features: string[]
  out_of_scope: string[]
  success_metrics: string[]
  assumptions: string[]
}

export interface TechChoice {
  layer: string
  technology: string
  version: string
  rationale: string
}

export interface APIEndpoint {
  method: string
  path: string
  description: string
  auth_required: boolean
  user_story_ids: string[]
}

export interface Component {
  name: string
  type: string
  location: string
  responsibility: string
  depends_on: string[]
}

export interface ArchitectureDoc {
  stack: TechChoice[]
  api_endpoints: APIEndpoint[]
  components: Component[]
  data_models: DataEntity[]
  folder_structure: Record<string, string>
  component_diagram_mermaid: string
  deployment_diagram_mermaid: string
  notes: string
}

export interface CodeFile {
  path: string
  content: string
  language: string
}

export interface FileBundle {
  files: CodeFile[]
  entry_point: string
  install_commands: string[]
  run_commands: string[]
  notes: string
}

export type CodeBundles = Record<string, FileBundle>

export interface ReviewIssue {
  severity: string
  file: string
  description: string
  suggested_fix: string
}

export interface ReviewReport {
  approved: boolean
  summary: string
  issues: ReviewIssue[]
  target_agent: string
  escalate_to_architect: boolean
}

export interface TestCase {
  name: string
  file: string
  passed: boolean
  duration_ms: number
  error_message: string | null
}

export interface TestReport {
  total: number
  passed: number
  failed: number
  skipped: number
  duration_ms: number
  cases: TestCase[]
  coverage_percent: number | null
  raw_output: string
  is_stub: boolean
}

export interface DevOpsBundle {
  dockerfile_backend: string | null
  dockerfile_frontend: string | null
  docker_compose: string
  github_actions_ci: string
  readme_run_instructions: string
  env_example: string
  other_files: Record<string, string>
}

export interface ArtifactMap {
  prd: PRD
  architecture: ArchitectureDoc
  code: CodeBundles
  review: ReviewReport
  tests: TestReport
  devops: DevOpsBundle
}

export interface ArtifactResponse<T extends ArtifactType = ArtifactType> {
  type: T
  content: ArtifactMap[T]
  format: string
}
