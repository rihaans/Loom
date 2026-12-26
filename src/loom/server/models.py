"""Pydantic models for API requests/responses."""

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

from loom._time import now_utc

# "priced": the model is in a price table and the figure is real.
# "free": a local provider; $0 is the true cost.
# "unknown": a paid model we have no price for - the figure is NOT a cost.
CostStatus = Literal["priced", "free", "unknown"]


class BuildRequest(BaseModel):
    """Request to start a new build."""

    description: str = Field(..., min_length=1, max_length=4000, description="Project description")
    interactive: bool = Field(default=False, description="Enable interactive mode")
    model: str | None = Field(
        default=None, max_length=200, description="LLM override, as provider:model"
    )


class BuildResponse(BaseModel):
    """Response after starting a build."""

    run_id: str
    thread_id: str
    status: str = "started"
    message: str = "Build started"


class RunStatus(BaseModel):
    """Status of a build run.

    `live` is False for a run read back from history: it finished (or was
    interrupted) under an earlier server process, so its artifacts are gone
    and only the summary figures remain.
    """

    run_id: str
    thread_id: str | None = None
    # pending, running, completed, failed, cancelled, interrupted
    status: str
    description: str
    started_at: datetime
    completed_at: datetime | None = None
    duration_seconds: float | None = None
    current_agent: str | None = None
    progress: int = 0  # 0-100
    error: str | None = None
    model: str | None = None
    completed_agents: list[str] = Field(default_factory=list)
    skipped_agents: list[str] = Field(default_factory=list)
    failed_agent: str | None = None
    total_tokens: int = 0
    total_cost_usd: float = 0.0
    cost_status: CostStatus = "unknown"
    # None: QA never produced a report. False: results were stubbed, not run.
    tests_verified: bool | None = None
    available_artifacts: list[str] = Field(default_factory=list)
    live: bool = True


class RunSummary(BaseModel):
    """Summary of a build run."""

    run_id: str
    description: str
    status: str
    started_at: datetime
    duration_seconds: float | None = None
    total_tokens: int = 0
    total_cost_usd: float = 0.0
    cost_status: CostStatus = "unknown"
    model: str | None = None
    tests_verified: bool | None = None
    error: str | None = None


class ArtifactResponse(BaseModel):
    """Response containing an artifact."""

    type: str  # prd, architecture, code, review, tests, devops
    content: Any
    format: str = "json"  # json, markdown, text


class WebSocketMessage(BaseModel):
    """Message sent over WebSocket."""

    type: str  # status, event, complete, heartbeat
    data: Any
    timestamp: datetime = Field(default_factory=now_utc)
