"""Background task runner for builds."""

import asyncio
import logging
import uuid
from collections import deque
from datetime import datetime
from typing import Any

from langgraph.types import Command

from loom._time import now_utc
from loom.config import LoomConfig, load_config
from loom.graph.builder import compile_graph
from loom.graph.checkpoint import (
    create_memory_checkpointer,
    generate_thread_id,
    get_checkpoint_config,
)
from loom.llm.cost import pricing_status
from loom.observability import BuildObserver, StreamEvent, StreamEventType
from loom.server.history import RunRecord, get_history
from loom.state.enums import Phase

logger = logging.getLogger(__name__)

# The agents the dashboard shows, in pipeline order. Progress is the share of
# these that have finished (or were skipped), so it only ever moves forward.
PIPELINE: tuple[str, ...] = (
    "product_manager",
    "architect",
    "frontend_dev",
    "backend_dev",
    "code_reviewer",
    "qa_engineer",
    "devops_engineer",
)

# Artifact name exposed over the API -> key in the graph state.
ARTIFACT_KEYS: dict[str, str] = {
    "prd": "prd",
    "architecture": "architecture",
    "code": "code_files",
    "review": "review_report",
    "tests": "test_report",
    "devops": "devops_files",
}

# State keys whose reducers append or merge rather than replace.
_APPEND_KEYS = frozenset({"costs", "events"})
_MERGE_KEYS = frozenset({"code_files"})

# Non-token events kept for clients that connect mid-run.
_BACKLOG_SIZE = 500

ACTIVE_STATUSES = frozenset({"pending", "running"})

# How long a cancel request waits for the build to wind down.
_CANCEL_WAIT_SECONDS = 5.0


def merge_node_update(state: dict[str, Any], output: Any) -> None:
    """Fold one node's state update into `state`, mirroring the graph reducers.

    Nodes return either a plain dict or a LangGraph `Command` whose `update`
    is the dict. Anything else carries no state and is ignored.
    """
    update = output.update if isinstance(output, Command) else output
    if not isinstance(update, dict):
        return
    for key, value in update.items():
        if key in _APPEND_KEYS:
            if value:
                state[key] = [*state.get(key, []), *value]
        elif key in _MERGE_KEYS:
            if value:
                state[key] = {**state.get(key, {}), **value}
        else:
            state[key] = value


class BuildRun:
    """Represents a single build run."""

    def __init__(
        self,
        run_id: str,
        description: str,
        config: LoomConfig,
        interactive: bool = False,
    ):
        self.run_id = run_id
        self.thread_id = generate_thread_id(description)
        self.description = description
        self.config = config
        self.interactive = interactive

        llm = config.llm_default
        self.model = f"{llm.provider}:{llm.model}"
        self.cost_status = pricing_status(llm.provider, llm.model)

        self.status = "pending"
        self.started_at = now_utc()
        self.completed_at: datetime | None = None
        self.current_agent: str | None = None
        self.completed_agents: list[str] = []
        self.skipped_agents: list[str] = []
        self.failed_agent: str | None = None
        self.error: str | None = None
        self._started_agents: set[str] = set()
        self._last_error_node: str | None = None
        self._graph_ended = False

        self.state: dict[str, Any] = {}
        self.observers: list[asyncio.Queue[dict[str, Any]]] = []
        self.backlog: deque[dict[str, Any]] = deque(maxlen=_BACKLOG_SIZE)

    # -- derived figures ---------------------------------------------------

    @property
    def is_active(self) -> bool:
        return self.status in ACTIVE_STATUSES

    @property
    def progress(self) -> int:
        if self.status == "completed":
            return 100
        settled = {*self.completed_agents, *self.skipped_agents} & set(PIPELINE)
        pct = int(len(settled) / len(PIPELINE) * 100)
        # Never claim 100% for a build that has not finished.
        return min(pct, 99)

    @property
    def total_tokens(self) -> int:
        return sum(c.input_tokens + c.output_tokens for c in self.state.get("costs", []))

    @property
    def total_cost_usd(self) -> float:
        return float(sum(c.cost_usd for c in self.state.get("costs", [])))

    @property
    def duration_seconds(self) -> float | None:
        end = self.completed_at or (now_utc() if self.is_active else None)
        return (end - self.started_at).total_seconds() if end else None

    @property
    def tests_verified(self) -> bool | None:
        """True/False once a test report exists; None before QA has run."""
        report = self.state.get("test_report")
        if report is None:
            return None
        return not getattr(report, "is_stub", False)

    @property
    def available_artifacts(self) -> list[str]:
        return [name for name, key in ARTIFACT_KEYS.items() if self.state.get(key)]

    def snapshot(self) -> dict[str, Any]:
        """The live figures every status message and status request carries."""
        return {
            "status": self.status,
            "progress": self.progress,
            "current_agent": self.current_agent,
            "completed_agents": list(self.completed_agents),
            "skipped_agents": list(self.skipped_agents),
            "failed_agent": self.failed_agent,
            "total_tokens": self.total_tokens,
            "total_cost_usd": self.total_cost_usd,
            "cost_status": self.cost_status,
            "tests_verified": self.tests_verified,
            "available_artifacts": self.available_artifacts,
            "error": self.error,
        }

    @property
    def graph_ended(self) -> bool:
        return self._graph_ended

    def blame(self) -> str | None:
        """The agent a failed build most plausibly failed in."""
        return self.current_agent or self._last_error_node

    # -- observers ---------------------------------------------------------

    def add_observer(self) -> asyncio.Queue[dict[str, Any]]:
        """Add an observer queue for this run."""
        queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue()
        self.observers.append(queue)
        return queue

    def remove_observer(self, queue: asyncio.Queue[dict[str, Any]]) -> None:
        """Remove an observer queue."""
        if queue in self.observers:
            self.observers.remove(queue)

    def notify(self, message: dict[str, Any]) -> None:
        """Deliver `message` to every observer, in order, without awaiting.

        Synchronous on purpose: scheduling one task per event (as this used to)
        lets the event loop reorder them, so a node's end could arrive before
        its start.
        """
        if message.get("type") == "event" and message["data"].get("event_type") != "llm_token":
            self.backlog.append(message)
        for queue in self.observers:
            queue.put_nowait(message)

    def broadcast_status(self) -> None:
        self.notify({"type": "status", "data": self.snapshot(), "timestamp": now_utc().isoformat()})

    # -- event handling ----------------------------------------------------

    def handle_event(self, event: StreamEvent) -> None:
        """Update run state from one stream event and forward it to observers."""
        node = event.node
        status_changed = False

        if event.type == StreamEventType.NODE_START and node:
            self._started_agents.add(node)
            if node in PIPELINE:
                self.current_agent = node
                status_changed = True

        elif event.type == StreamEventType.NODE_END and node:
            merge_node_update(self.state, (event.data or {}).get("output"))
            if node in PIPELINE and node not in self.completed_agents:
                self.completed_agents.append(node)
            # Frontend and backend run in parallel and merge at dev_merge; a
            # backend-only project never starts the frontend dev.
            if node == "dev_merge" and "frontend_dev" not in self._started_agents:
                if "frontend_dev" not in self.skipped_agents:
                    self.skipped_agents.append("frontend_dev")
            if self.current_agent == node:
                self.current_agent = None
            status_changed = True

        elif event.type == StreamEventType.GRAPH_END:
            self._graph_ended = True

        elif event.type == StreamEventType.ERROR and node in PIPELINE:
            # Remembered, not yet blamed: errors inside a node are often
            # retried successfully. Only a failed build names a failed agent.
            self._last_error_node = node

        self.notify(
            {
                "type": "event",
                "data": {
                    "event_type": event.type.value,
                    "node": node,
                    "agent": event.agent.value if event.agent else None,
                    "token": event.token,
                    "error": event.error,
                    "model": (event.data or {}).get("model")
                    if event.type == StreamEventType.LLM_START
                    else None,
                },
                "timestamp": event.timestamp.isoformat(),
            }
        )
        if status_changed:
            self.broadcast_status()


class BuildRunner:
    """Manages background build tasks."""

    def __init__(self) -> None:
        self.runs: dict[str, BuildRun] = {}
        self._tasks: dict[str, asyncio.Task[None]] = {}

    def create_run(
        self,
        description: str,
        config: LoomConfig | None = None,
        interactive: bool = False,
    ) -> BuildRun:
        """Create a new build run."""
        run_id = str(uuid.uuid4())[:8]
        if config is None:
            config = load_config()

        run = BuildRun(run_id, description, config, interactive)
        self.runs[run_id] = run
        self._persist(run)
        return run

    def get_run(self, run_id: str) -> BuildRun | None:
        """Get a run by ID."""
        return self.runs.get(run_id)

    def list_runs(self) -> list[BuildRun]:
        """List in-memory runs for this server process."""
        return list(self.runs.values())

    def _persist(self, run: BuildRun) -> None:
        """Write a summary of `run` to durable history.

        Best-effort: history is a convenience for the dashboard, so a failure
        here must never take down a build.
        """
        try:
            get_history().save(
                RunRecord(
                    run_id=run.run_id,
                    thread_id=run.thread_id,
                    description=run.description,
                    status=run.status,
                    started_at=run.started_at.isoformat(),
                    completed_at=run.completed_at.isoformat() if run.completed_at else None,
                    duration_seconds=run.duration_seconds if run.completed_at else None,
                    total_tokens=run.total_tokens,
                    total_cost_usd=run.total_cost_usd,
                    tests_verified=bool(run.tests_verified),
                    error=run.error,
                    extra={
                        "model": run.model,
                        "cost_status": run.cost_status,
                        "completed_agents": run.completed_agents,
                        "skipped_agents": run.skipped_agents,
                        "failed_agent": run.failed_agent,
                        "tests_run": run.tests_verified is not None,
                    },
                )
            )
        except Exception as e:  # pragma: no cover - defensive
            logger.warning(f"Could not persist run history for {run.run_id}: {e}")

    async def start_run(self, run: BuildRun) -> None:
        """Start a build run in the background."""
        task = asyncio.create_task(self._execute_run(run))
        self._tasks[run.run_id] = task
        task.add_done_callback(lambda _t: self._tasks.pop(run.run_id, None))

    async def cancel_run(self, run_id: str) -> bool:
        """Cancel a running build and wait for it to record that.

        Returns False if the run has no running task.
        """
        task = self._tasks.get(run_id)
        if task is None or task.done():
            return False
        task.cancel()
        await asyncio.wait({task}, timeout=_CANCEL_WAIT_SECONDS)
        return True

    async def _execute_run(self, run: BuildRun) -> None:
        """Execute a build run."""
        run.status = "running"
        run.broadcast_status()
        observer = BuildObserver()
        for event_type in StreamEventType:
            observer.on(event_type, run.handle_event)

        initial_state: dict[str, Any] = {
            "description": run.description,
            "phase": Phase.INIT,
            "interactive": run.interactive,
            "retry_count": 0,
            "max_retries": run.config.max_retries,
            "events": [],
            "costs": [],
            "code_files": {},
        }

        try:
            checkpointer = create_memory_checkpointer()
            graph = compile_graph(run.config, checkpointer=checkpointer)
            run_config = get_checkpoint_config(run.thread_id)

            final_state = await observer.observe(graph, initial_state, run_config)

            if run.graph_ended:
                # The graph's own final state is authoritative; the live merge
                # was only ever a preview of it.
                run.state = dict(final_state)
            # Otherwise the graph crashed and `final_state` is just the input
            # plus the error. Keep what the agents had already produced - the
            # PRD, the code, and above all the costs actually incurred.
            run.error = final_state.get("error")
            if run.error:
                run.state["error"] = run.error
            run.status = "failed" if run.error else "completed"
            if run.error:
                run.failed_agent = run.blame()

        except asyncio.CancelledError:
            run.status = "cancelled"
            run.error = "Cancelled from the dashboard"
            raise

        except Exception as e:
            logger.exception(f"Build run failed: {e}")
            run.status = "failed"
            run.error = str(e)
            run.failed_agent = run.blame()

        finally:
            run.completed_at = now_utc()
            run.current_agent = None
            self._persist(run)
            run.broadcast_status()
            run.notify(
                {
                    "type": "complete",
                    "data": {"status": run.status, "error": run.error},
                    "timestamp": now_utc().isoformat(),
                }
            )


# Global runner instance
_runner: BuildRunner | None = None


def get_runner() -> BuildRunner:
    """Get the global build runner."""
    global _runner
    if _runner is None:
        _runner = BuildRunner()
    return _runner
