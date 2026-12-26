import type {
  ArtifactResponse,
  ArtifactType,
  BuildRequest,
  BuildResponse,
  Health,
  RunStatus,
  RunSummary,
} from '../lib/types'

const BASE = '/api'
const TIMEOUT_MS = 15_000

/** An API failure with the server's own explanation, when it gave one. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
    this.name = 'ApiError'
  }

  get isNotFound() {
    return this.status === 404
  }

  /** The run exists in history, but its in-memory artifacts are gone. */
  get isGone() {
    return this.status === 410
  }

  get isNetwork() {
    return this.status === 0
  }
}

function detailFrom(body: unknown): string | null {
  if (!body || typeof body !== 'object' || !('detail' in body)) return null
  const detail = (body as { detail: unknown }).detail
  if (typeof detail === 'string') return detail
  // FastAPI validation errors: [{loc, msg, type}, ...]
  if (Array.isArray(detail) && detail.length > 0) {
    const first = detail[0] as { msg?: string; loc?: unknown[] }
    const field = Array.isArray(first.loc) ? first.loc[first.loc.length - 1] : null
    return first.msg ? (field ? `${String(field)}: ${first.msg}` : first.msg) : null
  }
  return null
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  if (init.signal) init.signal.addEventListener('abort', () => controller.abort())

  let response: Response
  try {
    response = await fetch(`${BASE}${path}`, {
      ...init,
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', ...init.headers },
    })
  } catch (err) {
    if (init.signal?.aborted) throw err
    const timedOut = controller.signal.aborted
    throw new ApiError(
      timedOut ? 'The server took too long to respond.' : 'Cannot reach the Loom server.',
      0,
    )
  } finally {
    clearTimeout(timer)
  }

  const body: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    throw new ApiError(
      detailFrom(body) ?? `Request failed (${response.status} ${response.statusText})`,
      response.status,
    )
  }
  return body as T
}

export const api = {
  health: (signal?: AbortSignal) => request<Health>('/health', { signal }),

  startBuild: (body: BuildRequest) =>
    request<BuildResponse>('/build', { method: 'POST', body: JSON.stringify(body) }),

  listRuns: (signal?: AbortSignal) => request<RunSummary[]>('/runs', { signal }),

  getRun: (runId: string, signal?: AbortSignal) =>
    request<RunStatus>(`/runs/${encodeURIComponent(runId)}`, { signal }),

  cancelRun: (runId: string) =>
    request<RunStatus>(`/runs/${encodeURIComponent(runId)}/cancel`, { method: 'POST' }),

  getArtifact: <T extends ArtifactType>(runId: string, type: T, signal?: AbortSignal) =>
    request<ArtifactResponse<T>>(
      `/runs/${encodeURIComponent(runId)}/artifacts/${type}`,
      { signal },
    ),

  downloadUrl: (runId: string) => `${BASE}/runs/${encodeURIComponent(runId)}/download`,
}

export function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message
  return 'Something went wrong.'
}
