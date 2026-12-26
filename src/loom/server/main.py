"""FastAPI application for Loom web dashboard."""

import asyncio
import io
import logging
import tempfile
import zipfile
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import datetime
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Response, WebSocket, WebSocketDisconnect
from fastapi.encoders import jsonable_encoder
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.types import Scope

from loom import __version__
from loom._time import now_utc
from loom.config import load_config, parse_llm_string
from loom.output.writer import materialize_state
from loom.server.history import RunRecord, get_history
from loom.server.models import (
    ArtifactResponse,
    BuildRequest,
    BuildResponse,
    RunStatus,
    RunSummary,
)
from loom.server.runner import ACTIVE_STATUSES, ARTIFACT_KEYS, BuildRun, get_runner

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Application lifespan handler."""
    logger.info("Starting Loom server")
    yield
    logger.info("Shutting down Loom server")


app = FastAPI(
    title="Loom",
    description="Autonomous software development team API",
    version=__version__,
    lifespan=lifespan,
)

# CORS for development
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# =============================================================================
# Build Routes
# =============================================================================


def _history_status(record: RunRecord) -> str:
    """A run history still lists as active belonged to a process that died."""
    return "interrupted" if record.status in ACTIVE_STATUSES else record.status


def _extra(record: RunRecord) -> dict[str, Any]:
    return record.extra or {}


def _tests_verified(record: RunRecord) -> bool | None:
    # Older rows predate `tests_run`; for them a False could mean either.
    if not _extra(record).get("tests_run", record.tests_verified):
        return None
    return record.tests_verified


def _summary_from_run(run: BuildRun) -> RunSummary:
    return RunSummary(
        run_id=run.run_id,
        description=run.description,
        status=run.status,
        started_at=run.started_at,
        duration_seconds=run.duration_seconds if run.completed_at else None,
        total_tokens=run.total_tokens,
        total_cost_usd=run.total_cost_usd,
        cost_status=run.cost_status,  # type: ignore[arg-type]
        model=run.model,
        tests_verified=run.tests_verified,
        error=run.error,
    )


def _summary_from_record(record: RunRecord) -> RunSummary:
    extra = _extra(record)
    return RunSummary(
        run_id=record.run_id,
        description=record.description,
        status=_history_status(record),
        started_at=datetime.fromisoformat(record.started_at),
        duration_seconds=record.duration_seconds,
        total_tokens=record.total_tokens,
        total_cost_usd=record.total_cost_usd,
        cost_status=extra.get("cost_status", "unknown"),
        model=extra.get("model"),
        tests_verified=_tests_verified(record),
        error=record.error,
    )


def _status_from_run(run: BuildRun) -> RunStatus:
    return RunStatus(
        run_id=run.run_id,
        thread_id=run.thread_id,
        description=run.description,
        started_at=run.started_at,
        completed_at=run.completed_at,
        duration_seconds=run.duration_seconds,
        model=run.model,
        live=True,
        **run.snapshot(),
    )


def _status_from_record(record: RunRecord) -> RunStatus:
    extra = _extra(record)
    status = _history_status(record)
    return RunStatus(
        run_id=record.run_id,
        thread_id=record.thread_id,
        status=status,
        description=record.description,
        started_at=datetime.fromisoformat(record.started_at),
        completed_at=(datetime.fromisoformat(record.completed_at) if record.completed_at else None),
        duration_seconds=record.duration_seconds,
        progress=100 if status == "completed" else 0,
        error=record.error
        or ("The server stopped before this build finished." if status == "interrupted" else None),
        model=extra.get("model"),
        completed_agents=list(extra.get("completed_agents", [])),
        skipped_agents=list(extra.get("skipped_agents", [])),
        failed_agent=extra.get("failed_agent"),
        total_tokens=record.total_tokens,
        total_cost_usd=record.total_cost_usd,
        cost_status=extra.get("cost_status", "unknown"),
        tests_verified=_tests_verified(record),
        available_artifacts=[],
        live=False,
    )


def _live_run(run_id: str) -> BuildRun:
    run = get_runner().get_run(run_id)
    if run is not None:
        return run
    if get_history().get(run_id) is not None:
        raise HTTPException(
            status_code=410,
            detail=(
                "This run finished under an earlier server process. Its summary is "
                "kept, but artifacts live in memory and are gone."
            ),
        )
    raise HTTPException(status_code=404, detail="Run not found")


@app.post("/api/build", response_model=BuildResponse, status_code=202)
async def start_build(request: BuildRequest) -> BuildResponse:
    """Start a new build."""
    runner = get_runner()
    description = request.description.strip()
    if not description:
        raise HTTPException(status_code=422, detail="Describe what you want to build.")

    # Load config with optional model override
    config = load_config()
    if request.model and request.model.strip():
        try:
            config.llm_default = parse_llm_string(request.model.strip())
        except ValueError as e:
            raise HTTPException(status_code=422, detail=f"Invalid model: {e}") from e

    run = runner.create_run(
        description=description,
        config=config,
        interactive=request.interactive,
    )
    await runner.start_run(run)

    return BuildResponse(
        run_id=run.run_id,
        thread_id=run.thread_id,
        status="started",
        message=f"Build started for: {description[:50]}",
    )


@app.get("/api/runs", response_model=list[RunSummary])
async def list_runs() -> list[RunSummary]:
    """List build runs, newest first.

    Live runs from this process take precedence; everything else comes from
    durable history so the list survives a server restart.
    """
    summaries: dict[str, RunSummary] = {
        record.run_id: _summary_from_record(record) for record in get_history().list()
    }
    for run in get_runner().list_runs():
        summaries[run.run_id] = _summary_from_run(run)

    return sorted(summaries.values(), key=lambda r: r.started_at, reverse=True)


@app.get("/api/runs/{run_id}", response_model=RunStatus)
async def get_run(run_id: str) -> RunStatus:
    """Get status of a specific run, live or from history."""
    run = get_runner().get_run(run_id)
    if run is not None:
        return _status_from_run(run)

    record = get_history().get(run_id)
    if record is not None:
        return _status_from_record(record)

    raise HTTPException(status_code=404, detail="Run not found")


@app.post("/api/runs/{run_id}/cancel", response_model=RunStatus)
async def cancel_run(run_id: str) -> RunStatus:
    """Stop a running build."""
    run = _live_run(run_id)
    if not run.is_active or not await get_runner().cancel_run(run_id):
        raise HTTPException(status_code=409, detail=f"Run is not running ({run.status}).")
    return _status_from_run(run)


@app.get("/api/runs/{run_id}/artifacts/{artifact_type}", response_model=ArtifactResponse)
async def get_artifact(run_id: str, artifact_type: str) -> ArtifactResponse:
    """Get a specific artifact from a run.

    Available while the run is in progress: each agent's output is merged in
    as soon as it finishes.
    """
    if artifact_type not in ARTIFACT_KEYS:
        raise HTTPException(status_code=400, detail=f"Unknown artifact type: {artifact_type}")

    run = _live_run(run_id)
    content = run.state.get(ARTIFACT_KEYS[artifact_type])
    if not content:
        raise HTTPException(status_code=404, detail=f"Artifact not found: {artifact_type}")

    return ArtifactResponse(
        type=artifact_type,
        content=jsonable_encoder(content),
        format="json",
    )


def _zip_project(state: dict[str, Any]) -> tuple[str, bytes]:
    """Write the project exactly as `loom build` would, then zip it."""
    with tempfile.TemporaryDirectory() as tmp:
        project_dir = materialize_state(state, Path(tmp))
        buffer = io.BytesIO()
        with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
            for path in sorted(project_dir.rglob("*")):
                if path.is_file():
                    arcname = Path(project_dir.name) / path.relative_to(project_dir)
                    archive.write(path, arcname.as_posix())
        return project_dir.name, buffer.getvalue()


@app.get("/api/runs/{run_id}/download")
async def download_project(run_id: str) -> Response:
    """Download the generated project as a zip archive."""
    run = _live_run(run_id)
    if not run.state.get("prd") or not (
        run.state.get("code_files") or run.state.get("devops_files")
    ):
        raise HTTPException(status_code=409, detail="No project files have been generated yet.")
    try:
        name, payload = await asyncio.to_thread(_zip_project, run.state)
    except ValueError as e:
        raise HTTPException(status_code=409, detail=str(e)) from e
    return Response(
        content=payload,
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{name}.zip"'},
    )


# =============================================================================
# WebSocket for Real-time Updates
# =============================================================================


@app.websocket("/ws/{run_id}")
async def websocket_endpoint(websocket: WebSocket, run_id: str) -> None:
    """WebSocket endpoint for real-time build updates.

    On connect the client gets the current status and a replay of the run's
    events so far, so a page opened (or reloaded) mid-build is complete.
    """
    run = get_runner().get_run(run_id)

    if not run:
        await websocket.close(code=4004, reason="Run not found")
        return

    await websocket.accept()
    # No await between these two lines: on one event loop, every message is
    # either in the backlog copy or will arrive on the queue - never both.
    queue = run.add_observer()
    backlog = list(run.backlog)

    try:
        await websocket.send_json(
            {"type": "status", "data": run.snapshot(), "timestamp": now_utc().isoformat()}
        )
        for message in backlog:
            await websocket.send_json(message)

        if not run.is_active:
            await websocket.send_json(
                {
                    "type": "complete",
                    "data": {"status": run.status, "error": run.error},
                    "timestamp": now_utc().isoformat(),
                }
            )
            await websocket.close()
            return

        while True:
            try:
                message = await asyncio.wait_for(queue.get(), timeout=30.0)
            except TimeoutError:
                await websocket.send_json({"type": "heartbeat", "timestamp": now_utc().isoformat()})
                continue

            await websocket.send_json(message)
            if message.get("type") == "complete":
                await websocket.close()
                break

    except WebSocketDisconnect:
        logger.debug(f"WebSocket disconnected for run {run_id}")
    finally:
        run.remove_observer(queue)


# =============================================================================
# Health Check
# =============================================================================


@app.get("/api/health")
async def health_check() -> dict[str, Any]:
    """Health check endpoint."""
    return {"status": "ok", "version": __version__, "timestamp": now_utc().isoformat()}


# =============================================================================
# Static Files (for production)
# =============================================================================


def find_dashboard_dist() -> Path | None:
    """Locate the built dashboard, whether installed or run from a checkout.

    Looks first inside the installed package (`loom/dashboard/`, populated by
    the wheel build), then falls back to `frontend/dist` in a source checkout.
    Returns None when the dashboard has not been built.
    """
    packaged = Path(__file__).resolve().parent.parent / "dashboard"
    if (packaged / "index.html").is_file():
        return packaged

    # Source checkout: src/loom/server/main.py -> repo root
    checkout = Path(__file__).resolve().parents[3] / "frontend" / "dist"
    if (checkout / "index.html").is_file():
        return checkout

    return None


class SPAStaticFiles(StaticFiles):
    """Static files that fall back to `index.html` for client-side routes.

    Without this, reloading or sharing a deep link such as `/build/ab12cd34`
    returns a 404, because no file by that name exists on disk.
    """

    async def get_response(self, path: str, scope: Scope) -> Response:
        try:
            return await super().get_response(path, scope)
        except StarletteHTTPException as exc:
            last = path.rsplit("/", 1)[-1]
            is_route = not path.startswith(("api", "ws")) and "." not in last
            if exc.status_code != 404 or not is_route:
                raise
            return await super().get_response("index.html", scope)


def mount_static_files(static_dir: Path) -> None:
    """Mount static files for the frontend."""
    if static_dir.exists():
        app.mount("/", SPAStaticFiles(directory=str(static_dir), html=True), name="static")
        logger.info(f"Mounted static files from {static_dir}")


def create_app(static_dir: Path | None = None) -> FastAPI:
    """Create the FastAPI application.

    Args:
        static_dir: Optional path to static files directory.

    Returns:
        Configured FastAPI application.
    """
    if static_dir:
        mount_static_files(static_dir)
    return app
