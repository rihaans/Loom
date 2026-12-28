"""The Docker sandbox runs a generated project's tests and reports them truthfully.

These run the real `loom-sandbox:latest` image, the same path the QA Engineer
takes: detect the test command, run it in the container, parse the output.

Without Docker they skip. In CI's sandbox job LOOM_REQUIRE_DOCKER=1 turns that
skip into a failure, so a missing image can never read as a passing job.
"""

import os

import pytest

from loom.agents.qa_engineer import _detect_test_framework
from loom.sandbox.models import ExecutionStatus, SandboxConfig, TestRunConfig
from loom.sandbox.parsers import parse_test_output
from loom.sandbox.runner import DockerNotAvailableError, SandboxRunner

pytestmark = pytest.mark.docker

APP = """\
def add(a: int, b: int) -> int:
    return a + b
"""

PASSING_TESTS = """\
from app import add


def test_adds():
    assert add(2, 3) == 5


def test_adds_negatives():
    assert add(-2, -3) == -5
"""

FAILING_TESTS = """\
from app import add


def test_adds():
    assert add(2, 3) == 5


def test_wrong_on_purpose():
    assert add(2, 2) == 5
"""


@pytest.fixture(scope="module")
def runner() -> SandboxRunner:
    reason = None
    try:
        sandbox = SandboxRunner(SandboxConfig(timeout_seconds=120, memory_limit="1g"))
        if not sandbox.is_available():
            reason = "sandbox image loom-sandbox:latest is not built"
    except DockerNotAvailableError as e:
        reason = str(e)
    if reason:
        if os.environ.get("LOOM_REQUIRE_DOCKER") == "1":
            pytest.fail(f"Docker sandbox required but unavailable: {reason}")
        pytest.skip(reason)
    return sandbox


async def _run_project(runner: SandboxRunner, tests: str):
    files = {
        "app.py": APP,
        "tests/__init__.py": "",
        "tests/conftest.py": "import sys, pathlib\n"
        "sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))\n",
        "tests/test_app.py": tests,
    }
    framework, command = _detect_test_framework(files)
    assert framework == "pytest"
    result = await runner.run_tests(
        TestRunConfig(files=files, command=command, framework=framework)
    )
    return result, parse_test_output(result.stdout, result.stderr, framework=framework)


async def test_passing_project_is_reported_as_passing(runner: SandboxRunner) -> None:
    result, report = await _run_project(runner, PASSING_TESTS)

    assert result.status == ExecutionStatus.SUCCESS, result.stderr or result.error
    assert result.exit_code == 0
    assert report.total == 2
    assert report.passed == 2
    assert report.failed == 0


async def test_failing_project_is_reported_as_failing(runner: SandboxRunner) -> None:
    result, report = await _run_project(runner, FAILING_TESTS)

    assert result.status == ExecutionStatus.FAILED
    assert result.exit_code != 0
    assert report.total == 2
    assert report.passed == 1
    assert report.failed == 1


async def test_sandbox_has_no_network(runner: SandboxRunner) -> None:
    result = await runner.run(
        "python -c \"import socket; socket.create_connection(('1.1.1.1', 53), timeout=3)\""
    )

    assert result.status != ExecutionStatus.SUCCESS
    assert result.exit_code != 0
