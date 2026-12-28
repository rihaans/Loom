# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed

- **Builds started from the dashboard, the TUI, and `loom plan` no longer
  crash on their first step.** `create_memory_checkpointer()` returned a
  sync-only `SqliteSaver`, and all three drive the graph with `astream_events`.
  It now returns a `MemorySaver`, which serves both.
- **A crashed build is no longer reported as completed.** The stream observer
  turned a graph exception into an event and returned the *input* state, so
  the build read as a clean, empty success. It now carries the error, and the
  dashboard keeps the artifacts and costs produced before the crash, instead
  of resetting to $0 spent.
- **Live progress works.** The event parser never emitted node start/end or
  chat-model events (an unreachable branch, and `on_llm_*` where chat models
  emit `on_chat_model_*`), so the dashboard's progress, active agent and
  activity log never moved. The TUI's pipeline view had the same blind spot.
- **The dashboard's cost meter showed 0 tokens / $0.0000 for every build.** It
  read fields the API never returned.
- **Dashboard deep links no longer 404** when served by `loom ui`, and history
  runs from an earlier server process open instead of spinning forever.
- **CI's sandbox job tests the sandbox.** It built the Docker image and then
  selected no tests, so it failed with "no tests collected". It now runs a
  passing and a failing project through the real sandbox and checks the
  reported counts, and that the container has no network. Without Docker
  these tests skip locally, but CI fails rather than skips.

- **Unverified test runs are no longer reported as passing.** When no sandbox
  is available, nothing is executed — the QA agent now marks its report
  `is_stub`, `all_passed` returns False, no coverage figure is invented, and
  the CLI prints an explicit warning. Previously a Docker-less machine got a
  green "5/5 passed, 85% coverage" that measured nothing.
- **Current Anthropic models are priced correctly.** `claude-opus-5`,
  `claude-sonnet-5`, and `claude-haiku-4-5` previously matched no pricing entry
  and reported `$0.00`. Prefix matching also billed `claude-opus-4-8` at Opus
  4.5's $15/$75 instead of $5/$25. Lookup is now exact-match with dated-snapshot
  normalisation, and unknown models report "unknown" rather than zero.
- **A missing LLM provider fails immediately with an actionable message.**
  Previously a run with no API key silently fell back to Ollama and died with
  three rounds of "All connection attempts failed".
- **`typer.Exit` is no longer swallowed** by the `build` command's exception
  handler, which printed a spurious `Error: 1` after every failed build.
- **`loom ui` works from a pip install.** The dashboard is now shipped inside
  the wheel and located via the package, not by walking up from `__file__`.
- CI is green again: resolved 9 `ruff check` violations and 1 formatting
  failure that would have failed every run.

### Performance

- **Artifact cache (new).** Each agent's output is cached against a hash of the
  prompts, rendered inputs, model and schema, so re-running a build reuses work
  instead of paying for it again.
  Measured end-to-end through the CLI on a local 7B model: an identical
  rebuild went from **177.3s to 10.8s with 8/8 stages reused (16.4x)**,
  producing **byte-identical project trees**. Parse retries share one cache
  entry with their first attempt, so a retry does not poison the rerun -
  before that fix the same build reused only 7 of 11 stages and produced
  different output. On by default; `--no-cache` to bypass, `loom cache
  status` / `loom cache clear` to inspect. Leave memory off (`--no-memory`)
  for reproducible runs: memory intentionally changes the architect's prompt
  each time, so it correctly invalidates the cache.
- **The reviewer no longer re-reads code it already reviewed.** On a revise
  iteration only the bundle the reviewer handed back is sent in full; the
  unchanged one is listed as a file index. The review prompt is dominated by the
  code dump and the reviewer is the node that repeats, so this is the largest
  avoidable cost in the loop: measured **40-56% off the dump** on a targeted
  re-review. Every file is still accounted for in the file count.
- **Stopped sending the JSON schema when the model is already bound to it.**
  Native structured output constrains the model to the schema, so repeating it
  in the prompt was dead weight. Measured saving: **~2,777 tokens per clean
  build, ~4,178 with a review loop** - 44-70% off each agent's prompt overhead.
  The text-parser fallback still gets the full schema, because it needs it.

### Added

- **The cost budget is now enforced.** `cost_budget_usd` has been configurable
  since the beginning but nothing ever read it - a $1 cap could not stop a $50
  build. It is now checked before each expensive agent, stopping the run with
  what was spent and what the cap was.

- `--require-sandbox` on `loom build` — fail rather than produce unverified results.
- `--no-overwrite` on `loom build` — refuse to write into a non-empty output directory.
- `BuildResult.tests_verified` and `BuildResult.cost_status` so API consumers can
  tell a real result from an unmeasured one.
- Durable dashboard run history in `~/.loom/runs.db`; the build list now survives
  a server restart.
- `CONTRIBUTING.md` and this changelog.
- **A production dashboard.** Live pipeline with per-agent state, streaming
  model output, rendered artifact viewers (PRD, architecture, code browser,
  review, tests, DevOps), project `.zip` download, stopping a build, searchable
  and filterable history with measured spend, an API health indicator, error
  boundaries and a 404 page, keyboard-accessible tabs, mobile layouts, and
  route-level code splitting (the initial bundle halved to ~70 KB gzip).
- **A new look for the dashboard.** Warm paper instead of dark glass: an
  ivory ground, one clay accent, an editorial serif (Newsreader) for headings
  and Instrument Sans for the interface. A sidebar holds recent builds, the
  home page leads with a single composer, the pipeline reads top to bottom, and
  artifacts render as documents. Dark mode follows the system setting.
- API: `POST /api/runs/{id}/cancel`, `GET /api/runs/{id}/download`, a `review`
  artifact, and run status that carries tokens, cost and `cost_status`, test
  verification, per-agent progress, and which artifacts exist. WebSocket
  clients that connect mid-build get the event backlog.
- Dashboard CI: ESLint (zero warnings), type-checking, and Vitest.

### Changed

- Default Anthropic model is now `claude-sonnet-5` (was `claude-sonnet-4-5`).
- PyPI distribution name is `loom-build`; the installed command remains `loom`.
- Documented minimum Python is 3.11, matching what `pyproject.toml` has always required.
- Dashboard: dropped `axios` and `zustand`; upgraded `react-router-dom` to v7
  (v6 carries an open-redirect advisory).
- Runs left `running` by a server that died are reported as `interrupted`.

## [0.1.0] - 2026-07-24

Initial development release: multi-agent pipeline (PM → Architect → parallel
devs → Code Reviewer → QA → DevOps), chat REPL, web dashboard, Docker sandbox,
vector memory, ADR generation.
