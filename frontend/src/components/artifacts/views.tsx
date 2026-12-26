import { useMemo, type ReactNode } from 'react'
import { CheckCircle2, CircleSlash, Lock, XCircle } from 'lucide-react'
import type {
  ArchitectureDoc,
  CodeBundles,
  DevOpsBundle,
  PRD,
  ReviewReport,
  TestReport,
} from '../../lib/types'
import { agentLabel } from '../../lib/agents'
import { formatDuration } from '../../lib/format'
import { Alert, Badge, CopyButton } from '../ui'
import { cx } from '../../lib/cx'
import FileBrowser, { type BrowsableFile } from './FileBrowser'

// ---------------------------------------------------------------------------
// Building blocks
// ---------------------------------------------------------------------------

function Section({ title, count, children }: { title: string; count?: number; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h3 className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider text-muted">
        <span className="text-accent">◇</span>
        {title}
        {count !== undefined && <span className="text-faint">{count}</span>}
      </h3>
      {children}
    </section>
  )
}

function Bullets({ items }: { items: string[] }) {
  if (items.length === 0) return <p className="text-sm text-muted">None listed.</p>
  return (
    <ul className="space-y-1.5 text-sm text-soft">
      {items.map((item, i) => (
        <li key={i} className="flex gap-2">
          <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-accent/60" aria-hidden />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  )
}

function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-line">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-line bg-white/[0.02]">
          <tr>
            {head.map((h) => (
              <th key={h} scope="col" className="px-3 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-muted">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((cells, i) => (
            <tr key={i} className="align-top">
              {cells.map((cell, j) => (
                <td key={j} className="px-3 py-2.5 text-soft">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function CodeBlock({ code, label }: { code: string; label: string }) {
  return (
    <div className="overflow-hidden rounded-xl border border-line">
      <div className="flex items-center justify-between border-b border-line px-3 py-1.5">
        <span className="font-mono text-xs text-muted">{label}</span>
        <CopyButton text={code} />
      </div>
      <pre className="max-h-80 overflow-auto bg-surface-950/60 p-3 font-mono text-xs leading-relaxed text-soft">
        {code}
      </pre>
    </div>
  )
}

const PRIORITY_TONE = { P0: 'accent', P1: 'muted', P2: 'muted' } as const
const METHOD_TONE: Record<string, 'ok' | 'accent' | 'warn' | 'err' | 'muted'> = {
  GET: 'ok',
  POST: 'accent',
  PUT: 'warn',
  PATCH: 'warn',
  DELETE: 'err',
}

// ---------------------------------------------------------------------------
// PRD
// ---------------------------------------------------------------------------

export function PrdView({ prd }: { prd: PRD }) {
  return (
    <div className="space-y-8">
      <header>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-xl font-semibold text-ink">{prd.project_name}</h2>
          <Badge>{prd.project_type.replace(/_/g, ' ')}</Badge>
          <Badge className="text-muted">{prd.project_slug}</Badge>
        </div>
        <p className="mt-2 text-soft">{prd.one_liner}</p>
        {prd.target_users.length > 0 && (
          <p className="mt-2 text-sm text-muted">
            For: <span className="text-soft">{prd.target_users.join(' · ')}</span>
          </p>
        )}
      </header>

      <Section title="User stories" count={prd.user_stories.length}>
        <div className="grid gap-3">
          {prd.user_stories.map((story) => (
            <article key={story.id} className="rounded-xl border border-line bg-white/[0.015] p-4">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-muted">{story.id}</span>
                <Badge tone={PRIORITY_TONE[story.priority as keyof typeof PRIORITY_TONE] ?? 'muted'}>
                  {story.priority}
                </Badge>
              </div>
              <p className="mt-2 text-sm text-ink">
                As a <em className="not-italic text-accent">{story.role}</em>, I want to {story.goal}, so that{' '}
                {story.benefit}.
              </p>
              {story.acceptance_criteria.length > 0 && (
                <ul className="mt-3 space-y-1 text-sm text-soft">
                  {story.acceptance_criteria.map((c, i) => (
                    <li key={i} className="flex gap-2">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-faint" aria-hidden />
                      {c}
                    </li>
                  ))}
                </ul>
              )}
            </article>
          ))}
        </div>
      </Section>

      <div className="grid gap-8 md:grid-cols-2">
        <Section title="Must have">
          <Bullets items={prd.must_have_features} />
        </Section>
        <Section title="Nice to have">
          <Bullets items={prd.nice_to_have_features} />
        </Section>
        <Section title="Out of scope">
          <Bullets items={prd.out_of_scope} />
        </Section>
        <Section title="Success metrics">
          <Bullets items={prd.success_metrics} />
        </Section>
      </div>

      {prd.data_entities.length > 0 && <EntitiesSection entities={prd.data_entities} title="Data entities" />}

      {prd.assumptions.length > 0 && (
        <Section title="Assumptions">
          <Bullets items={prd.assumptions} />
        </Section>
      )}
    </div>
  )
}

function EntitiesSection({ entities, title }: { entities: PRD['data_entities']; title: string }) {
  return (
    <Section title={title} count={entities.length}>
      <div className="grid gap-3 md:grid-cols-2">
        {entities.map((e) => (
          <div key={e.name} className="rounded-xl border border-line bg-white/[0.015] p-4">
            <div className="font-mono text-sm font-semibold text-ink">{e.name}</div>
            <p className="mt-1 text-sm text-soft">{e.description}</p>
            {Object.keys(e.fields).length > 0 && (
              <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 font-mono text-xs">
                {Object.entries(e.fields).map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="text-soft">{k}</dt>
                    <dd className="text-muted">{v}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        ))}
      </div>
    </Section>
  )
}

// ---------------------------------------------------------------------------
// Architecture
// ---------------------------------------------------------------------------

export function ArchitectureView({ doc }: { doc: ArchitectureDoc }) {
  const folders = Object.entries(doc.folder_structure)
  return (
    <div className="space-y-8">
      <Section title="Stack" count={doc.stack.length}>
        <Table
          head={['Layer', 'Technology', 'Why']}
          rows={doc.stack.map((t) => [
            <span className="font-mono text-xs uppercase text-muted">{t.layer}</span>,
            <span className="whitespace-nowrap font-mono text-ink">
              {t.technology}
              {t.version && t.version !== 'latest' && <span className="text-muted"> {t.version}</span>}
            </span>,
            t.rationale,
          ])}
        />
      </Section>

      {doc.api_endpoints.length > 0 && (
        <Section title="API" count={doc.api_endpoints.length}>
          <Table
            head={['Method', 'Path', 'Description', '']}
            rows={doc.api_endpoints.map((ep) => [
              <Badge tone={METHOD_TONE[ep.method] ?? 'muted'}>{ep.method}</Badge>,
              <code className="whitespace-nowrap font-mono text-xs text-ink">{ep.path}</code>,
              ep.description,
              ep.auth_required ? (
                <span title="Requires authentication">
                  <Lock className="h-3.5 w-3.5 text-muted" aria-label="Requires authentication" />
                </span>
              ) : null,
            ])}
          />
        </Section>
      )}

      {doc.components.length > 0 && (
        <Section title="Components" count={doc.components.length}>
          <div className="grid gap-3 md:grid-cols-2">
            {doc.components.map((c) => (
              <div key={c.name} className="rounded-xl border border-line bg-white/[0.015] p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-semibold text-ink">{c.name}</span>
                  <Badge>{c.type}</Badge>
                  <span className="font-mono text-xs text-muted">{c.location}</span>
                </div>
                <p className="mt-1.5 text-sm text-soft">{c.responsibility}</p>
                {c.depends_on.length > 0 && (
                  <p className="mt-2 font-mono text-xs text-muted">→ {c.depends_on.join(', ')}</p>
                )}
              </div>
            ))}
          </div>
        </Section>
      )}

      {doc.data_models.length > 0 && <EntitiesSection entities={doc.data_models} title="Data models" />}

      {folders.length > 0 && (
        <Section title="Folder structure">
          <div className="rounded-xl border border-line bg-surface-950/60 p-4 font-mono text-xs">
            {folders.map(([path, purpose]) => (
              <div key={path} className="flex gap-4 py-0.5">
                <span className="w-56 shrink-0 truncate text-ink">{path}</span>
                <span className="text-muted">{purpose}</span>
              </div>
            ))}
          </div>
        </Section>
      )}

      {(doc.component_diagram_mermaid || doc.deployment_diagram_mermaid) && (
        <Section title="Diagrams (mermaid)">
          <div className="grid gap-3 lg:grid-cols-2">
            {doc.component_diagram_mermaid && (
              <CodeBlock code={doc.component_diagram_mermaid} label="components.mmd" />
            )}
            {doc.deployment_diagram_mermaid && (
              <CodeBlock code={doc.deployment_diagram_mermaid} label="deployment.mmd" />
            )}
          </div>
        </Section>
      )}

      {doc.notes && (
        <Section title="Notes">
          <p className="whitespace-pre-wrap text-sm text-soft">{doc.notes}</p>
        </Section>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Code
// ---------------------------------------------------------------------------

export function CodeView({ bundles }: { bundles: CodeBundles }) {
  const files = useMemo<BrowsableFile[]>(
    () =>
      Object.entries(bundles).flatMap(([group, bundle]) =>
        (bundle.files ?? []).map((f) => ({ ...f, group })),
      ),
    [bundles],
  )
  const entries = Object.entries(bundles)

  return (
    <div className="space-y-6">
      <FileBrowser files={files} emptyLabel="No code files yet" />
      <div className="grid gap-3 md:grid-cols-2">
        {entries.map(([name, b]) => (
          <div key={name} className="rounded-xl border border-line bg-white/[0.015] p-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-sm font-semibold text-ink">{name}</span>
              <span className="font-mono text-xs text-muted">{b.files.length} files</span>
            </div>
            <dl className="mt-2 space-y-1.5 font-mono text-xs">
              <div className="flex gap-2">
                <dt className="w-16 shrink-0 text-muted">entry</dt>
                <dd className="truncate text-soft">{b.entry_point}</dd>
              </div>
              {b.install_commands.length > 0 && (
                <div className="flex gap-2">
                  <dt className="w-16 shrink-0 text-muted">install</dt>
                  <dd className="text-soft">{b.install_commands.join(' && ')}</dd>
                </div>
              )}
              {b.run_commands.length > 0 && (
                <div className="flex gap-2">
                  <dt className="w-16 shrink-0 text-muted">run</dt>
                  <dd className="text-soft">{b.run_commands.join(' && ')}</dd>
                </div>
              )}
            </dl>
            {b.notes && <p className="mt-2 text-xs text-muted">{b.notes}</p>}
          </div>
        ))}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// DevOps — laid out exactly as `loom build` writes it to disk
// ---------------------------------------------------------------------------

export function DevopsView({ bundle }: { bundle: DevOpsBundle }) {
  const files = useMemo<BrowsableFile[]>(() => {
    const out: BrowsableFile[] = []
    if (bundle.dockerfile_backend) out.push({ path: 'backend/Dockerfile', content: bundle.dockerfile_backend })
    if (bundle.dockerfile_frontend) out.push({ path: 'frontend/Dockerfile', content: bundle.dockerfile_frontend })
    if (bundle.docker_compose) out.push({ path: 'docker-compose.yml', content: bundle.docker_compose })
    if (bundle.github_actions_ci) out.push({ path: '.github/workflows/ci.yml', content: bundle.github_actions_ci })
    if (bundle.readme_run_instructions) out.push({ path: 'README.md', content: bundle.readme_run_instructions })
    if (bundle.env_example) out.push({ path: '.env.example', content: bundle.env_example })
    for (const [path, content] of Object.entries(bundle.other_files ?? {})) out.push({ path, content })
    return out
  }, [bundle])
  return <FileBrowser files={files} emptyLabel="No DevOps files yet" />
}

// ---------------------------------------------------------------------------
// Tests — a stubbed report must never read as a pass
// ---------------------------------------------------------------------------

export function TestsView({ report }: { report: TestReport }) {
  if (report.is_stub) {
    return (
      <div className="space-y-4">
        <Alert tone="warn" title="Tests NOT RUN">
          No sandbox was available (Docker or a local runner), so the generated tests were never executed.
          There is no evidence either way about whether this code works. Install Docker and rebuild to get
          a real test run.
        </Alert>
        <p className="text-sm text-muted">
          {report.total} test{report.total === 1 ? '' : 's'} were generated but not executed.
        </p>
      </div>
    )
  }

  const pct = report.total ? Math.round((report.passed / report.total) * 100) : 0
  const allPassed = report.total > 0 && report.failed === 0

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          ['passed', report.passed, 'text-ok'],
          ['failed', report.failed, report.failed ? 'text-err' : 'text-ink'],
          ['skipped', report.skipped, 'text-soft'],
          ['duration', formatDuration(report.duration_ms / 1000), 'text-soft'],
          [
            'coverage',
            report.coverage_percent == null ? 'not measured' : `${report.coverage_percent.toFixed(0)}%`,
            report.coverage_percent == null ? 'text-muted' : 'text-soft',
          ],
        ].map(([label, value, color]) => (
          <div key={label as string} className="rounded-xl border border-line bg-white/[0.015] px-3 py-2.5">
            <div className="font-mono text-[11px] uppercase tracking-wider text-muted">{label}</div>
            <div className={cx('mt-0.5 font-mono text-base tabular-nums', color as string)}>{value}</div>
          </div>
        ))}
      </div>

      <div>
        <div className="mb-1.5 flex justify-between font-mono text-xs text-muted">
          <span>
            {report.passed} of {report.total} passed
          </span>
          <span>{pct}%</span>
        </div>
        <div className="flex h-2 overflow-hidden rounded-full bg-white/[0.04]">
          <div className="bg-ok" style={{ width: `${report.total ? (report.passed / report.total) * 100 : 0}%` }} />
          <div className="bg-err" style={{ width: `${report.total ? (report.failed / report.total) * 100 : 0}%` }} />
        </div>
      </div>

      {allPassed && <Alert tone="ok" title="All tests passed in the sandbox" />}

      <Section title="Cases" count={report.cases.length}>
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
          {[...report.cases]
            .sort((a, b) => Number(a.passed) - Number(b.passed))
            .map((tc, i) => (
              <li key={`${tc.file}::${tc.name}::${i}`} className="px-4 py-2.5">
                <div className="flex items-center gap-2.5">
                  {tc.passed ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-ok" aria-label="passed" />
                  ) : (
                    <XCircle className="h-4 w-4 shrink-0 text-err" aria-label="failed" />
                  )}
                  <span className="min-w-0 flex-1 truncate font-mono text-sm text-ink">{tc.name}</span>
                  <span className="hidden truncate font-mono text-xs text-muted sm:block">{tc.file}</span>
                  <span className="shrink-0 font-mono text-xs tabular-nums text-faint">
                    {Math.round(tc.duration_ms)}ms
                  </span>
                </div>
                {tc.error_message && (
                  <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap rounded-lg bg-err/5 p-2.5 font-mono text-xs text-err">
                    {tc.error_message}
                  </pre>
                )}
              </li>
            ))}
        </ul>
      </Section>

      {report.raw_output && (
        <details className="group">
          <summary className="cursor-pointer font-mono text-xs text-muted hover:text-soft">raw output</summary>
          <pre className="mt-2 max-h-80 overflow-auto rounded-xl border border-line bg-surface-950/60 p-3 font-mono text-xs text-soft">
            {report.raw_output}
          </pre>
        </details>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Code review
// ---------------------------------------------------------------------------

const SEVERITY_TONE = { critical: 'err', major: 'warn', minor: 'muted' } as const
const SEVERITY_ORDER = { critical: 0, major: 1, minor: 2 } as Record<string, number>

export function ReviewView({ report }: { report: ReviewReport }) {
  const issues = [...report.issues].sort(
    (a, b) => (SEVERITY_ORDER[a.severity] ?? 9) - (SEVERITY_ORDER[b.severity] ?? 9),
  )
  return (
    <div className="space-y-6">
      <Alert
        tone={report.approved ? 'ok' : 'warn'}
        title={report.approved ? 'Approved for QA' : `Changes requested from ${agentLabel(report.target_agent)}`}
      >
        {report.summary}
      </Alert>
      {report.escalate_to_architect && (
        <Alert tone="warn" title="Escalated to the architect">
          The reviewer judged the problem to be in the design, not the implementation.
        </Alert>
      )}
      <Section title="Issues" count={issues.length}>
        {issues.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-muted">
            <CircleSlash className="h-4 w-4" aria-hidden /> No issues raised.
          </p>
        ) : (
          <ul className="space-y-3">
            {issues.map((issue, i) => (
              <li key={i} className="rounded-xl border border-line bg-white/[0.015] p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={SEVERITY_TONE[issue.severity as keyof typeof SEVERITY_TONE] ?? 'muted'}>
                    {issue.severity}
                  </Badge>
                  <code className="font-mono text-xs text-muted">{issue.file || 'cross-cutting'}</code>
                </div>
                <p className="mt-2 text-sm text-ink">{issue.description}</p>
                <p className="mt-1.5 text-sm text-soft">
                  <span className="font-mono text-xs text-accent">fix → </span>
                  {issue.suggested_fix}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  )
}
