import { useEffect, useState } from 'react'
import { Hourglass, RefreshCw } from 'lucide-react'
import { api, errorMessage, ApiError } from '../api/client'
import type { ArtifactMap, ArtifactType } from '../lib/types'
import { Alert, Button, EmptyState, Spinner } from './ui'
import {
  ArchitectureView,
  CodeView,
  DevopsView,
  PrdView,
  ReviewView,
  TestsView,
} from './artifacts/views'

const PRODUCER: Record<ArtifactType, string> = {
  prd: 'the product manager',
  architecture: 'the architect',
  code: 'the developers',
  review: 'the code reviewer',
  tests: 'QA',
  devops: 'DevOps',
}

interface Props {
  runId: string
  type: ArtifactType
  available: boolean
  /** Changes whenever the run advances, so the artifact is re-read. */
  version: string
  runActive: boolean
}

type Loaded = { [K in ArtifactType]: { type: K; content: ArtifactMap[K] } }[ArtifactType]

export default function ArtifactPanel({ runId, type, available, version, runActive }: Props) {
  const [data, setData] = useState<Loaded | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [nonce, setNonce] = useState(0)

  // Drop the previous tab's content immediately when switching.
  useEffect(() => {
    setData(null)
    setError(null)
  }, [type, runId])

  useEffect(() => {
    if (!available) return
    const controller = new AbortController()
    setLoading(true)
    api
      .getArtifact(runId, type, controller.signal)
      .then((res) => {
        setData({ type, content: res.content } as Loaded)
        setError(null)
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        if (err instanceof ApiError && err.isNotFound) return // not produced yet
        setError(errorMessage(err))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [runId, type, available, version, nonce])

  if (!available) {
    return (
      <EmptyState icon={Hourglass} title={`No ${type === 'prd' ? 'PRD' : type} yet`}>
        {runActive
          ? `This appears as soon as ${PRODUCER[type]} finishes.`
          : `${PRODUCER[type].replace(/^the /, '').replace(/^\w/, (c) => c.toUpperCase())} did not produce this in this run.`}
      </EmptyState>
    )
  }

  if (error && !data) {
    return (
      <div className="p-4">
        <Alert
          tone="err"
          title="Could not load this artifact"
          action={
            <Button size="sm" icon={RefreshCw} onClick={() => setNonce((n) => n + 1)}>
              retry
            </Button>
          }
        >
          {error}
        </Alert>
      </div>
    )
  }

  if (!data || data.type !== type) return <Spinner className="h-64" label={`Loading ${type}`} />

  return (
    <div className="relative">
      {loading && (
        <div className="absolute right-0 top-0" aria-hidden>
          <Spinner className="h-5 w-5" label="Refreshing" />
        </div>
      )}
      {data.type === 'prd' && <PrdView prd={data.content} />}
      {data.type === 'architecture' && <ArchitectureView doc={data.content} />}
      {data.type === 'code' && <CodeView bundles={data.content} />}
      {data.type === 'review' && <ReviewView report={data.content} />}
      {data.type === 'tests' && <TestsView report={data.content} />}
      {data.type === 'devops' && <DevopsView bundle={data.content} />}
    </div>
  )
}
