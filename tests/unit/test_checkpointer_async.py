"""The in-memory checkpointer must work with async graph execution.

The dashboard runner, the TUI, `loom plan` and `loom build --plan` all stream
the graph with `astream_events`. A sync-only SqliteSaver made every one of them
crash on the first step - and the observer then reported the crash as a
successful, empty build.
"""

from typing import TypedDict

from langgraph.graph import END, StateGraph

from loom.graph.checkpoint import create_memory_checkpointer, get_checkpoint_config


class _S(TypedDict, total=False):
    x: int


def _graph():  # type: ignore[no-untyped-def]
    g = StateGraph(_S)
    g.add_node("step", lambda s: {"x": s.get("x", 0) + 1})
    g.set_entry_point("step")
    g.add_edge("step", END)
    return g.compile(checkpointer=create_memory_checkpointer())


async def test_async_streaming_works_with_the_memory_checkpointer() -> None:
    graph = _graph()
    config = get_checkpoint_config("thread-async")
    events = [e async for e in graph.astream_events({"x": 1}, config=config, version="v2")]
    assert events, "no events streamed"
    state = await graph.aget_state(config)
    assert state.values == {"x": 2}


def test_sync_execution_still_works() -> None:
    graph = _graph()
    config = get_checkpoint_config("thread-sync")
    assert graph.invoke({"x": 1}, config=config) == {"x": 2}
    assert graph.get_state(config).values == {"x": 2}
