"""The dashboard's server side: event parsing, live run state, and the HTTP API.

These guard the bugs that made the dashboard look broken: node events that
were never emitted, a crashed build reported as completed, history runs that
404'd, and deep links that 404'd once the dashboard was served by the API.
"""

import io
import zipfile
from pathlib import Path
from typing import Any, TypedDict

import pytest
from fastapi.testclient import TestClient
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.messages import AIMessage
from langgraph.graph import END, StateGraph
from langgraph.types import Command

from loom.config import load_config
from loom.observability import BuildObserver, StreamEventType
from loom.server import history as history_module
from loom.server import main as main_module
from loom.server import runner as runner_module
from loom.server.history import RunHistory, RunRecord
from loom.server.runner import PIPELINE, BuildRun, BuildRunner, merge_node_update
from loom.state.enums import AgentRole, Priority, ProjectType
from loom.state.models import (
    PRD,
    CodeFile,
    CostEntry,
    DevOpsBundle,
    FileBundle,
    TestReport,
    UserStory,
)

# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------


class _S(TypedDict, total=False):
    x: int
    text: str


def _prd() -> PRD:
    return PRD(
        project_name="Todo App",
        project_slug="todo-app",
        project_type=ProjectType.FULLSTACK_WEB,
        one_liner="A simple todo app",
        target_users=["users"],
        user_stories=[
            UserStory(
                id="US-001",
                role="user",
                goal="create todo",
                benefit="track tasks",
                acceptance_criteria=["Can create"],
                priority=Priority.P0,
            )
        ],
        must_have_features=["Create todo"],
    )


def _finished_state() -> dict[str, Any]:
    return {
        "prd": _prd(),
        "code_files": {
            "backend": FileBundle(
                files=[CodeFile(path="src/main.py", content="print('hi')", language="python")],
                entry_point="src/main.py",
            )
        },
        "devops_files": DevOpsBundle(docker_compose="services: {}"),
        "costs": [
            CostEntry(
                agent=AgentRole.ARCHITECT,
                model="m",
                input_tokens=100,
                output_tokens=50,
                cost_usd=0.25,
            )
        ],
    }


@pytest.fixture
def history(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> RunHistory:
    store = RunHistory(tmp_path / "runs.db")
    monkeypatch.setattr(history_module, "_history", store)
    return store


@pytest.fixture
def runner(monkeypatch: pytest.MonkeyPatch) -> BuildRunner:
    fresh = BuildRunner()
    monkeypatch.setattr(runner_module, "_runner", fresh)
    return fresh


@pytest.fixture
def client(history: RunHistory, runner: BuildRunner) -> TestClient:
    return TestClient(main_module.app)


def _live_run(runner: BuildRunner, status: str = "completed") -> BuildRun:
    run = BuildRun("live0001", "a todo app", load_config())
    run.status = status
    run.state = _finished_state()
    runner.runs[run.run_id] = run
    return run


# ---------------------------------------------------------------------------
# Event parsing
# ---------------------------------------------------------------------------


class TestEventParsing:
    async def test_node_events_fire_once_per_node_in_order(self) -> None:
        graph = StateGraph(_S)
        graph.add_node("product_manager", lambda s: {"x": 1})
        graph.add_node("architect", lambda s: {"x": 2})
        graph.set_entry_point("product_manager")
        graph.add_edge("product_manager", "architect")
        graph.add_edge("architect", END)

        observer = BuildObserver()
        seen: list[tuple[str, str | None]] = []
        for t in StreamEventType:
            observer.on(t, lambda e: seen.append((e.type.value, e.node)))

        final = await observer.observe(graph.compile(), {"x": 0})

        assert final == {"x": 2}
        assert [s for s in seen if s[0].startswith("node")] == [
            ("node_start", "product_manager"),
            ("node_end", "product_manager"),
            ("node_start", "architect"),
            ("node_end", "architect"),
        ]

    async def test_chat_model_tokens_are_streamed_with_their_node(self) -> None:
        model = GenericFakeChatModel(messages=iter([AIMessage(content="hello world")]))

        async def architect(state: _S) -> _S:
            chunks = [c async for c in model.astream("hi")]
            return {"text": "".join(str(c.content) for c in chunks)}

        graph = StateGraph(_S)
        graph.add_node("architect", architect)
        graph.set_entry_point("architect")
        graph.add_edge("architect", END)

        observer = BuildObserver()
        tokens: list[tuple[str | None, str | None]] = []
        observer.on(StreamEventType.LLM_TOKEN, lambda e: tokens.append((e.node, e.token)))
        await observer.observe(graph.compile(), {"text": ""})

        assert "".join(t for _, t in tokens if t) == "hello world"
        assert {node for node, _ in tokens} == {"architect"}

    async def test_a_crashed_graph_is_not_reported_as_success(self) -> None:
        def boom(state: _S) -> _S:
            raise RuntimeError("kaput")

        graph = StateGraph(_S)
        graph.add_node("architect", boom)
        graph.set_entry_point("architect")
        graph.add_edge("architect", END)

        final = await BuildObserver().observe(graph.compile(), {"x": 0})

        assert final.get("error") == "kaput"


# ---------------------------------------------------------------------------
# Live run state
# ---------------------------------------------------------------------------


class TestLiveRunState:
    def test_merge_follows_the_graph_reducers(self) -> None:
        state: dict[str, Any] = {"costs": [1], "code_files": {"a": 1}, "error": None}
        merge_node_update(state, {"costs": [2], "code_files": {"b": 2}, "phase": "x"})
        merge_node_update(state, Command(update={"costs": [3], "error": "e"}))
        merge_node_update(state, None)

        assert state == {
            "costs": [1, 2, 3],
            "code_files": {"a": 1, "b": 2},
            "phase": "x",
            "error": "e",
        }

    def test_progress_never_reads_100_until_the_run_completes(self) -> None:
        run = BuildRun("r", "d", load_config())
        run.status = "running"
        run.completed_agents = list(PIPELINE)
        assert run.progress == 99
        run.status = "completed"
        assert run.progress == 100

    def test_tests_verified_distinguishes_not_run_from_stubbed(self) -> None:
        run = BuildRun("r", "d", load_config())
        assert run.tests_verified is None
        stub = TestReport(total=5, passed=5, failed=0, duration_ms=0, is_stub=True)
        run.state["test_report"] = stub
        assert run.tests_verified is False

    def test_events_are_delivered_in_order_and_backlogged(self) -> None:
        run = BuildRun("r", "d", load_config())
        queue = run.add_observer()
        from loom._time import now_utc
        from loom.observability.streaming import StreamEvent

        run.handle_event(StreamEvent(StreamEventType.NODE_START, now_utc(), node="architect"))
        run.handle_event(StreamEvent(StreamEventType.LLM_TOKEN, now_utc(), token="x"))
        run.handle_event(
            StreamEvent(
                StreamEventType.NODE_END,
                now_utc(),
                node="architect",
                data={"output": {"costs": _finished_state()["costs"]}},
            )
        )

        kinds = []
        while not queue.empty():
            m = queue.get_nowait()
            kinds.append(m["data"].get("event_type") or m["type"])
        assert kinds == ["node_start", "status", "llm_token", "node_end", "status"]
        # Tokens are not replayed to late joiners; node events are.
        assert [m["data"]["event_type"] for m in run.backlog] == ["node_start", "node_end"]
        assert run.completed_agents == ["architect"]
        assert run.total_tokens == 150


# ---------------------------------------------------------------------------
# HTTP API
# ---------------------------------------------------------------------------


class TestApi:
    def test_history_run_opens_instead_of_404(
        self, client: TestClient, history: RunHistory
    ) -> None:
        history.save(
            RunRecord(
                run_id="old00001",
                thread_id="t",
                description="old build",
                status="completed",
                started_at="2026-01-01T00:00:00+00:00",
                total_cost_usd=1.5,
                extra={"model": "anthropic:x", "cost_status": "priced", "tests_run": False},
            )
        )
        body = client.get("/api/runs/old00001").json()
        assert body["live"] is False
        assert body["status"] == "completed"
        assert body["cost_status"] == "priced"
        assert body["tests_verified"] is None

        art = client.get("/api/runs/old00001/artifacts/prd")
        assert art.status_code == 410

    def test_a_run_left_running_by_a_dead_server_reads_interrupted(
        self, client: TestClient, history: RunHistory
    ) -> None:
        history.save(
            RunRecord(
                run_id="dead0001",
                thread_id="t",
                description="d",
                status="running",
                started_at="2026-01-01T00:00:00+00:00",
            )
        )
        assert client.get("/api/runs/dead0001").json()["status"] == "interrupted"
        assert client.get("/api/runs").json()[0]["status"] == "interrupted"

    def test_unknown_run_and_artifact_type(self, client: TestClient) -> None:
        assert client.get("/api/runs/nope").status_code == 404
        assert client.get("/api/runs/nope/artifacts/bogus").status_code == 400

    def test_cost_is_reported_with_its_status(
        self, client: TestClient, runner: BuildRunner
    ) -> None:
        run = _live_run(runner)
        body = client.get(f"/api/runs/{run.run_id}").json()
        assert body["total_tokens"] == 150
        assert body["total_cost_usd"] == pytest.approx(0.25)
        assert body["cost_status"] in {"priced", "free", "unknown"}
        assert set(body["available_artifacts"]) == {"prd", "code", "devops"}

    def test_artifacts_serialise_nested_models(
        self, client: TestClient, runner: BuildRunner
    ) -> None:
        run = _live_run(runner)
        body = client.get(f"/api/runs/{run.run_id}/artifacts/code").json()
        assert body["content"]["backend"]["files"][0]["path"] == "src/main.py"

    def test_download_zips_the_project_as_loom_build_would(
        self, client: TestClient, runner: BuildRunner
    ) -> None:
        run = _live_run(runner)
        resp = client.get(f"/api/runs/{run.run_id}/download")
        assert resp.status_code == 200
        assert 'filename="todo-app.zip"' in resp.headers["content-disposition"]
        names = zipfile.ZipFile(io.BytesIO(resp.content)).namelist()
        assert "todo-app/src/main.py" in names
        assert "todo-app/docker-compose.yml" in names

    def test_download_before_anything_is_generated(
        self, client: TestClient, runner: BuildRunner
    ) -> None:
        run = _live_run(runner, status="running")
        run.state = {}
        assert client.get(f"/api/runs/{run.run_id}/download").status_code == 409

    def test_cancel_a_run_that_is_not_running(
        self, client: TestClient, runner: BuildRunner
    ) -> None:
        run = _live_run(runner)
        assert client.post(f"/api/runs/{run.run_id}/cancel").status_code == 409

    def test_invalid_input_is_rejected_not_a_500(self, client: TestClient) -> None:
        assert client.post("/api/build", json={"description": "   "}).status_code == 422
        assert client.post("/api/build", json={"description": "x" * 5000}).status_code == 422


class TestSpaFallback:
    def test_deep_links_serve_the_app_and_missing_assets_still_404(self, tmp_path: Path) -> None:
        (tmp_path / "index.html").write_text("<html>app</html>", encoding="utf-8")
        (tmp_path / "assets").mkdir()
        (tmp_path / "assets" / "app.js").write_text("js", encoding="utf-8")

        from fastapi import FastAPI

        app = FastAPI()
        app.mount("/", main_module.SPAStaticFiles(directory=str(tmp_path), html=True))
        c = TestClient(app)

        assert c.get("/build/ab12cd34").text == "<html>app</html>"
        assert c.get("/assets/app.js").text == "js"
        assert c.get("/assets/missing.js").status_code == 404
        assert c.get("/api/unknown").status_code == 404


class TestCrashKeepsWork:
    async def test_a_crash_keeps_artifacts_and_costs_already_produced(
        self, runner: BuildRunner, history: RunHistory, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        """A failed build used to reset to its input: no PRD, and $0 spent."""
        done = _finished_state()

        def build(config: Any, checkpointer: Any = None) -> Any:
            g = StateGraph(dict)  # type: ignore[type-var]
            g.add_node("product_manager", lambda s: {"prd": done["prd"], "costs": done["costs"]})

            def crash(s: Any) -> Any:
                raise RuntimeError("review blew up")

            g.add_node("code_reviewer", crash)
            g.set_entry_point("product_manager")
            g.add_edge("product_manager", "code_reviewer")
            g.add_edge("code_reviewer", END)
            return g.compile(checkpointer=checkpointer)

        monkeypatch.setattr(runner_module, "compile_graph", build)
        run = runner.create_run("crashy", load_config())
        await runner._execute_run(run)

        assert run.status == "failed"
        assert run.error == "review blew up"
        assert run.failed_agent == "code_reviewer"
        assert run.state["prd"].project_slug == "todo-app"
        assert run.total_cost_usd == pytest.approx(0.25)
        assert history.get(run.run_id).total_cost_usd == pytest.approx(0.25)  # type: ignore[union-attr]
