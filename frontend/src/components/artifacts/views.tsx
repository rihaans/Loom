import { useMemo, type ReactNode } from 'react'
import { CheckCircle2, CircleSlash, Lock, XCircle } from 'lucide-react'
import type { ArchitectureDoc, CodeBundles, DevOpsBundle, PRD, ReviewReport, TestReport } from '../../lib/types'
import { agentLabel } from '../../lib/agents'
import { cx } from '../../lib/cx'
import { formatDuration } from '../../lib/format'
import { Alert, Badge, CopyButton } from '../ui'
import FileBrowser, { type BrowsableFile } from './FileBrowser'

// ---------------------------------------------------------------------------
// Building blocks — a document, not a dashboard
// ---------------------------------------------------------------------------

/** A sheet of paper for document-like artifacts. */
export function Sheet({ children }: { children: ReactNode }) {
  return <article className="card px-6 py-7 sm:px-10 sm:py-10">{children}</article>
}

function Section({ title, count, children }: { title: string; count?: number; children: ReactNode }) {
  return (
    <section className="space-y-4">
      <h3 className="flex items-baseline gap-2">
        <span className="display text-[1.35rem]">{title}</span>
        {count !== undefined && <span className="text-sm text-faint tabular-nums">{count}</span>}
      </h3>
      {children}
    </section>
  )
}

function Bullets({ items }: { items: string[] }) {
  if (items.length === 0) return <p className="text-sm text-faint">None listed.</p>
  return (
    <ul className="space-y-2 text-[15px] text-soft">
      {items.map((item, i) => (
        <li key={i} className="flex gap-3">
          <span className="mt-[11px] h-px w-2.5 shrink-0 bg-faint" aria-hidden />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  )
}

function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="-mx-1 overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-line">
            {head.map((h, i) => (
              <th key={i} scope="col" className="px-1 pb-2.5 pr-4 text-xs font-medium text-muted">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((cells, i) => (
            <tr key={i} className="align-top">
              {cells.map((cell, j) => (
                <td key={j} className="px-1 py-3 pr-4 text-soft">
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
      <div className="flex items-center justify-between border-b border-line bg-sunken/60 py-1 pl-3.5 pr-1.5">
        <span className="font-mono text-xs text-muted">{label}</span>
        <CopyButton text={code} />
      </div>
      <pre className="max-h-80 overflow-auto bg-sunken/30 p-4 font-mono text-xs leading-relaxed text-soft">{code}</pre>
    </div>
  )
}

function Divider() {
  return <hr className="border-line" />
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
    <Sheet>
      <div className="space-y-10">
        <header className="max-w-2xl">
          <div className="eyebrow">{prd.project_type.replace(/_/g, ' ')}</div>
          <h2 className="display mt-2 text-[2rem] leading-tight">{prd.project_name}</h2>
          <p className="mt-3 text-lg leading-relaxed text-soft">{prd.one_liner}</p>
          {prd.target_users.length > 0 && (
            <p className="mt-3 text-sm text-muted">
              For {prd.target_users.join(', ')}
            </p>
          )}
        </header>

        <Divider />

        <Section title="User stories" count={prd.user_stories.length}>
          <div className="divide-y divide-line">
            {prd.user_stories.map((story) => (
              <article key={story.id} className="py-5 first:pt-1 last:pb-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-muted">{story.id}</span>
                  <Badge tone={PRIORITY_TONE[story.priority as keyof typeof PRIORITY_TONE] ?? 'muted'}>
                    {story.priority}
                  </Badge>
                </div>
                <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-ink">
                  As a <span className="font-medium">{story.role}</span>, I want to {story.goal}, so that {story.benefit}.
                </p>
                {story.acceptance_criteria.length > 0 && (
                  <ul className="mt-3 space-y-1.5 text-sm text-soft">
                    {story.acceptance_criteria.map((c, i) => (
                      <li key={i} className="flex gap-2.5">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-faint" strokeWidth={1.5} aria-hidden />
                        {c}
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            ))}
          </div>
        </Section>

        <Divider />

        <div className="grid gap-10 md:grid-cols-2">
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

        {prd.data_entities.length > 0 && (
          <>
            <Divider />
            <EntitiesSection entities={prd.data_entities} title="Data entities" />
          </>
        )}

        {prd.assumptions.length > 0 && (
          <>
            <Divider />
            <Section title="Assumptions">
              <Bullets items={prd.assumptions} />
            </Section>
          </>
        )}
      </div>
    </Sheet>
  )
}

function EntitiesSection({ entities, title }: { entities: PRD['data_entities']; title: string }) {
  return (
    <Section title={title} count={entities.length}>
      <div className="grid gap-4 md:grid-cols-2">
        {entities.map((e) => (
          <div key={e.name} className="rounded-xl border border-line p-4">
            <div className="font-mono text-sm font-medium text-ink">{e.name}</div>
            <p className="mt-1 text-sm text-muted">{e.description}</p>
            {Object.keys(e.fields).length > 0 && (
              <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-5 gap-y-1 border-t border-line pt-3 font-mono text-xs">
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
    <Sheet>
      <div className="space-y-10">
        <Section title="Stack" count={doc.stack.length}>
          <Table
            head={['Layer', 'Technology', 'Why']}
            rows={doc.stack.map((t) => [
              <span className="capitalize text-muted">{t.layer}</span>,
              <span className="whitespace-nowrap font-medium text-ink">
                {t.technology}
                {t.version && t.version !== 'latest' && <span className="font-normal text-muted"> {t.version}</span>}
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
                <Badge tone={METHOD_TONE[ep.method] ?? 'muted'} className="font-mono">
                  {ep.method}
                </Badge>,
                <code className="whitespace-nowrap font-mono text-[13px] text-ink">{ep.path}</code>,
                ep.description,
                ep.auth_required ? (
                  <span title="Requires authentication">
                    <Lock className="h-3.5 w-3.5 text-muted" strokeWidth={1.75} aria-label="Requires authentication" />
                  </span>
                ) : null,
              ])}
            />
          </Section>
        )}

        {doc.components.length > 0 && (
          <Section title="Components" count={doc.components.length}>
            <div className="grid gap-4 md:grid-cols-2">
              {doc.components.map((c) => (
                <div key={c.name} className="rounded-xl border border-line p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-medium text-ink">{c.name}</span>
                    <Badge>{c.type.replace(/_/g, ' ')}</Badge>
                  </div>
                  <p className="mt-1.5 text-sm text-soft">{c.responsibility}</p>
                  {c.depends_on.length > 0 && (
                    <p className="mt-2 text-xs text-muted">
                      Depends on <span className="font-mono">{c.depends_on.join(', ')}</span>
                    </p>
                  )}
                </div>
              ))}
            </div>
          </Section>
        )}

        {doc.data_models.length > 0 && <EntitiesSection entities={doc.data_models} title="Data models" />}

        {folders.length > 0 && (
          <Section title="Folder structure">
            <div className="rounded-xl border border-line bg-sunken/40 px-4 py-3 font-mono text-[13px]">
              {folders.map(([path, purpose]) => (
                <div key={path} className="flex gap-6 py-1">
                  <span className="w-48 shrink-0 truncate text-ink">{path}</span>
                  <span className="text-muted">{purpose}</span>
                </div>
              ))}
            </div>
          </Section>
        )}

        {(doc.component_diagram_mermaid || doc.deployment_diagram_mermaid) && (
          <Section title="Diagrams">
            <div className="grid gap-4 lg:grid-cols-2">
              {doc.component_diagram_mermaid && <CodeBlock code={doc.component_diagram_mermaid} label="components.mmd" />}
              {doc.deployment_diagram_mermaid && <CodeBlock code={doc.deployment_diagram_mermaid} label="deployment.mmd" />}
            </div>
          </Section>
        )}

        {doc.notes && (
          <Section title="Notes">
            <p className="max-w-2xl whitespace-pre-wrap text-[15px] leading-relaxed text-soft">{doc.notes}</p>
          </Section>
        )}
      </div>
    </Sheet>
  )
}

// ---------------------------------------------------------------------------
// Code
// ---------------------------------------------------------------------------

export function CodeView({ bundles }: { bundles: CodeBundles }) {
  const files = useMemo<BrowsableFile[]>(
    () => Object.entries(bundles).flatMap(([group, bundle]) => (bundle.files ?? []).map((f) => ({ ...f, group }))),
    [bundles],
  )
  const entries = Object.entries(bundles)

  return (
    <div className="space-y-4">
      <FileBrowser files={files} emptyLabel="No code files yet" />
      <div className="grid gap-4 md:grid-cols-2">
        {entries.map(([name, b]) => (
          <div key={name} className="card p-5">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-medium capitalize text-ink">{name}</span>
              <span className="text-xs text-muted">{b.files.length} files</span>
            </div>
            <dl className="mt-3 space-y-1.5 text-[13px]">
              {[
                ['Entry', b.entry_point],
                ['Install', b.install_commands.join(' && ')],
                ['Run', b.run_commands.join(' && ')],
              ]
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k} className="flex gap-3">
                    <dt className="w-14 shrink-0 text-muted">{k}</dt>
                    <dd className="min-w-0 break-all font-mono text-xs leading-5 text-soft">{v}</dd>
                  </div>
                ))}
            </dl>
            {b.notes && <p className="mt-3 text-xs text-muted">{b.notes}</p>}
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
      <Sheet>
        <div className="space-y-4">
          <Alert tone="warn" title="Tests were not run">
            No sandbox was available (Docker or a local runner), so the generated tests were never executed. There is
            no evidence either way about whether this code works. Install Docker and rebuild to get a real test run.
          </Alert>
          <p className="text-sm text-muted">
            {report.total} test{report.total === 1 ? ' was' : 's were'} generated but not executed.
          </p>
        </div>
      </Sheet>
    )
  }

  const pct = report.total ? Math.round((report.passed / report.total) * 100) : 0
  const allPassed = report.total > 0 && report.failed === 0
  const figures: Array<[string, ReactNode, string]> = [
    ['Passed', report.passed, 'text-ok'],
    ['Failed', report.failed, report.failed ? 'text-err' : 'text-ink'],
    ['Skipped', report.skipped, 'text-ink'],
    ['Duration', formatDuration(report.duration_ms / 1000), 'text-ink'],
    [
      'Coverage',
      report.coverage_percent == null ? 'Not measured' : `${report.coverage_percent.toFixed(0)}%`,
      report.coverage_percent == null ? 'text-muted' : 'text-ink',
    ],
  ]

  return (
    <Sheet>
      <div className="space-y-8">
        <div>
          <div className="flex items-baseline justify-between">
            <h2 className="display text-[1.75rem]">
              {report.passed} of {report.total} passed
            </h2>
            <span className="text-sm tabular-nums text-muted">{pct}%</span>
          </div>
          <div className="mt-3 flex h-1.5 overflow-hidden rounded-full bg-ink/[0.07]">
            <div className="bg-ok" style={{ width: `${report.total ? (report.passed / report.total) * 100 : 0}%` }} />
            <div className="bg-err" style={{ width: `${report.total ? (report.failed / report.total) * 100 : 0}%` }} />
          </div>
          <dl className="mt-5 grid grid-cols-2 gap-y-4 sm:grid-cols-5">
            {figures.map(([label, value, color]) => (
              <div key={label}>
                <dt className="text-xs text-muted">{label}</dt>
                <dd className={cx('mt-0.5 text-[15px] font-medium tabular-nums', color)}>{value}</dd>
              </div>
            ))}
          </dl>
        </div>

        {allPassed && <Alert tone="ok" title="All tests passed in the sandbox" />}

        <Section title="Cases" count={report.cases.length}>
          <ul className="divide-y divide-line border-y border-line">
            {[...report.cases]
              .sort((a, b) => Number(a.passed) - Number(b.passed))
              .map((tc, i) => (
                <li key={`${tc.file}::${tc.name}::${i}`} className="py-2.5">
                  <div className="flex items-center gap-3">
                    {tc.passed ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-ok" strokeWidth={1.75} aria-label="passed" />
                    ) : (
                      <XCircle className="h-4 w-4 shrink-0 text-err" strokeWidth={1.75} aria-label="failed" />
                    )}
                    <span className="min-w-0 flex-1 truncate font-mono text-[13px] text-ink">{tc.name}</span>
                    <span className="hidden truncate font-mono text-xs text-faint sm:block">{tc.file}</span>
                    <span className="w-14 shrink-0 text-right text-xs tabular-nums text-muted">
                      {Math.round(tc.duration_ms)} ms
                    </span>
                  </div>
                  {tc.error_message && (
                    <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap rounded-lg bg-err/[0.06] p-3 font-mono text-xs text-err">
                      {tc.error_message}
                    </pre>
                  )}
                </li>
              ))}
          </ul>
        </Section>

        {report.raw_output && (
          <details className="group">
            <summary className="cursor-pointer text-sm text-muted hover:text-ink">Raw output</summary>
            <pre className="mt-3 max-h-80 overflow-auto rounded-xl border border-line bg-sunken/40 p-4 font-mono text-xs text-soft">
              {report.raw_output}
            </pre>
          </details>
        )}
      </div>
    </Sheet>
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
    <Sheet>
      <div className="space-y-8">
        <header className="max-w-2xl">
          <div className={cx('eyebrow', report.approved ? '!text-ok' : '!text-warn')}>
            {report.approved ? 'Approved for QA' : `Changes requested from ${agentLabel(report.target_agent)}`}
          </div>
          <p className="display mt-2 text-[1.4rem] leading-snug">{report.summary}</p>
        </header>
        {report.escalate_to_architect && (
          <Alert tone="warn" title="Escalated to the architect">
            The reviewer judged the problem to be in the design, not the implementation.
          </Alert>
        )}
        <Section title="Issues" count={issues.length}>
          {issues.length === 0 ? (
            <p className="flex items-center gap-2 text-sm text-muted">
              <CircleSlash className="h-4 w-4" strokeWidth={1.75} aria-hidden /> No issues raised.
            </p>
          ) : (
            <ul className="divide-y divide-line border-y border-line">
              {issues.map((issue, i) => (
                <li key={i} className="py-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={SEVERITY_TONE[issue.severity as keyof typeof SEVERITY_TONE] ?? 'muted'} className="capitalize">
                      {issue.severity}
                    </Badge>
                    <code className="font-mono text-xs text-muted">{issue.file || 'Cross-cutting'}</code>
                  </div>
                  <p className="mt-2 text-[15px] text-ink">{issue.description}</p>
                  <p className="mt-1.5 text-sm text-soft">
                    <span className="font-medium text-ink">Fix: </span>
                    {issue.suggested_fix}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </Sheet>
  )
}
