"""A student taken off the approved list stops costing money at once.

The JWT lasts JWT_EXPIRE_HOURS (30 days by default) and login is the only place that read
the approved list, so a removed student's open browser kept paid tutor replies, patient
turns and grading until it expired. Every route that can reach a paid model now asks the
database first.

This check limits cost and guards no data, so unlike the staff check it fails OPEN: only a
definite "not on the list" is refused.
"""
import dis
import importlib
import inspect
import pkgutil
import sys
import types
from contextlib import ExitStack
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

from tools.api import routers
from tools.api.server import app
from tools.shared.jwt_utils import (
    _current_staff_role as real_staff_role,   # both taken before conftest's stubs go in
    _may_use_ai as real_lookup,
    create_access_token,
)

client = TestClient(app)

_CASE = {
    "case_id": "case_paid", "title": "Routine IOP check", "difficulty": "beginner",
    "topic": "iop_va_measurement", "role": "any", "estimated_minutes": 15,
    "patient": {"name": "Mr Tan", "age": 60, "presenting_complaint": "review"},
    "examination_findings": {}, "rubric": {}, "history": {},
}
_STEP = {"step_number": 1, "action": "Greet the patient", "critical": False}
_SAID = [{"role": "user", "content": "What is normal IOP?"}]

# Every route that can reach a paid model, with a body that gets past validation.
STUDENT_ROUTES: dict[tuple[str, str], dict | None] = {
    ("POST", "/api/chat"): {"messages": _SAID},
    ("POST", "/api/cases/{case_id}/chat"): {"messages": _SAID},
    ("POST", "/api/cases/{case_id}/observe"): {"messages": _SAID, "already_ticked": []},
    ("POST", "/api/cases/{case_id}/action"): {
        "action_label": "Measure IOP", "technique": "I would seat the patient", "finding": "",
        "satisfies_steps": [1]},
    ("POST", "/api/cases/{case_id}/submit"): {
        "messages": _SAID, "findings": "f", "recommendation": "r", "performed_steps": []},
    ("POST", "/api/flashcards/check"): {
        "question": "q", "correct_answer": "a", "student_answer": "b"},
    ("GET", "/api/study-suggestion"): None,
}
# Staff only: require_staff already reads the caller's current role on these.
STAFF_ROUTES = {
    ("GET", "/api/admin/student/{student_id}/insights"),
    ("GET", "/api/supervisor/insights"),
}
_PAID_SDKS = ("google.genai", "google.cloud")


# ── which routes can cost money: read from the code, not from memory ─────────────

def _codes(code):
    yield code
    for const in code.co_consts:
        if isinstance(const, types.CodeType):
            yield from _codes(const)


def _reaches_a_paid_model(fn, seen: set) -> bool:
    """Whether `fn`, or any tools.* function it names, gets hold of a paid SDK client.

    Follows names rather than calls, so `asyncio.to_thread(ask, ...)`, a function imported
    inside the handler and a nested stream generator all count.
    """
    fn = inspect.unwrap(fn)
    if fn in seen:
        return False
    seen.add(fn)
    for code in _codes(fn.__code__):
        found, modules, last = [], [], None
        for ins in dis.get_instructions(code):
            if ins.opname == "IMPORT_NAME":
                if ins.argval.startswith(_PAID_SDKS):
                    return True
                if ins.argval.startswith("tools"):
                    last = importlib.import_module(ins.argval)
                    modules.append(last)
                else:
                    last = None
            elif ins.opname == "IMPORT_FROM" and last is not None:
                found.append(getattr(last, ins.argval, None))
        named = [fn.__globals__.get(name) for name in code.co_names]
        modules += [m for m in named if isinstance(m, types.ModuleType)]
        if any(m.__name__.startswith(_PAID_SDKS) for m in modules):
            return True
        found += named + [getattr(m, name, None) for m in modules
                          if m.__name__.startswith("tools") for name in code.co_names]
        for target in found:
            if not inspect.isfunction(target) or not target.__module__.startswith("tools."):
                continue
            if target.__name__ == "_ensure_sdk_clients" or _reaches_a_paid_model(target, seen):
                return True
    return False


def _paid_routes() -> set[tuple[str, str]]:
    modules = [importlib.import_module(f"{routers.__name__}.{m.name}")
               for m in pkgutil.iter_modules(routers.__path__)]
    return {(method, route.path) for module in modules for route in module.router.routes
            if _reaches_a_paid_model(route.endpoint, set()) for method in route.methods}


PAID_ROUTES = _paid_routes()   # before conftest swaps _ensure_sdk_clients out


def test_every_route_that_can_cost_money_is_checked_here():
    """New paid route? Add `require_ai_access` to it, then list it above so it is tested."""
    assert PAID_ROUTES == set(STUDENT_ROUTES) | STAFF_ROUTES


# ── the account, as the database holds it now ────────────────────────────────────

@pytest.fixture(autouse=True)
def _use_the_real_lookups():
    with patch("tools.shared.jwt_utils._may_use_ai", new=real_lookup), \
         patch("tools.shared.jwt_utils._current_staff_role", new=real_staff_role):
        yield


@pytest.fixture
def account(monkeypatch):
    """The caller's rows. Default: an identity on neither the approved list nor the staff."""
    monkeypatch.delenv("SUPER_ADMIN_EMAIL", raising=False)
    rows = {
        "linked": AsyncMock(return_value=None),
        "consent": AsyncMock(return_value={"student_id": "stu_1", "email": "Stu@test.com"}),
        "approved": AsyncMock(return_value=None),
        "supervisor": AsyncMock(return_value=None),
    }
    with patch("tools.shared.db.get_approved_by_student_id", new=rows["linked"]), \
         patch("tools.shared.db.get_consent_by_student_id", new=rows["consent"]), \
         patch("tools.shared.db.get_approved", new=rows["approved"]), \
         patch("tools.shared.db.get_supervisor", new=rows["supervisor"]):
        yield rows


@pytest.fixture
def model_calls():
    """Live mode with the SDK swapped for a recorder: every paid path ends here."""
    calls = []

    def _no_sdk():
        calls.append(1)
        raise RuntimeError("no SDK in tests")

    checklist = {"procedure_name": "NCT", "steps": [_STEP], "source": "checklist"}
    with ExitStack() as es:
        for name, module in list(sys.modules.items()):
            if name.startswith("tools.") and hasattr(module, "MOCK_MODE"):
                es.enter_context(patch.object(module, "MOCK_MODE", False))
        for target, value in {
            "tools.shared.gemini_client._ensure_sdk_clients": _no_sdk,
            "tools.shared.db.get_profile": AsyncMock(return_value={"role": "OA"}),
            "tools.api.routers.cases.load_case": lambda _id: dict(_CASE),
            "tools.api.routers.cases._station_checklist": lambda _case: checklist,
        }.items():
            es.enter_context(patch(target, new=value))
        yield calls


def _call(method: str, path: str, role: str = "student"):
    url = path.replace("{case_id}", "case_paid").replace("{student_id}", "stu_9")
    token = create_access_token("stu_1", role, "OA" if role == "student" else "")
    return TestClient(app, raise_server_exceptions=False).request(
        method, url, json=STUDENT_ROUTES.get((method, path)), cookies={"eyebot_token": token})


# ── removed means refused, before anything is spent ──────────────────────────────

@pytest.mark.parametrize("method,path", list(STUDENT_ROUTES))
def test_a_removed_students_old_token_costs_nothing(method, path, account, model_calls):
    r = _call(method, path)
    assert r.status_code == 403, f"{method} {path} -> {r.status_code}"
    assert "approved list" in r.json()["detail"]
    assert not model_calls


@pytest.mark.parametrize("method,path", sorted(STAFF_ROUTES))
@pytest.mark.parametrize("role", ["student", "trainer"])
def test_a_removed_account_cannot_reach_the_staff_ai(method, path, role, account, model_calls):
    assert _call(method, path, role).status_code == 403
    assert not model_calls


@pytest.mark.parametrize("method,path", list(STUDENT_ROUTES))
def test_an_approved_student_still_reaches_the_model(method, path, account, model_calls):
    """The control: without it, the refusals above could pass by never getting that far."""
    account["linked"].return_value = {"email": "stu@test.com"}
    assert _call(method, path).status_code != 403
    assert model_calls, f"{method} {path} never reached the model, so its 403 test proves nothing"


def test_a_removed_student_is_refused_even_if_their_profile_read_fails(account, model_calls):
    """The tutor reads both at once: one failing must not discard the other's answer."""
    with patch("tools.api.routers.chat.get_profile", new=AsyncMock(side_effect=RuntimeError("down"))):
        assert _call("POST", "/api/chat").status_code == 403
    assert not model_calls


# ── who passes ───────────────────────────────────────────────────────────────────

def test_a_linked_student_costs_one_read(account, model_calls):
    account["linked"].return_value = {"email": "stu@test.com"}
    assert _call("POST", "/api/chat").status_code == 200
    account["linked"].assert_awaited_once_with("stu_1")
    for other in ("consent", "approved", "supervisor"):
        account[other].assert_not_awaited()


def test_a_student_whose_link_was_never_written_passes_by_email(account, model_calls):
    """Login writes student_id onto the approved row best-effort, so it can be missing."""
    account["approved"].side_effect = lambda email: {"email": email} if email == "stu@test.com" else None
    assert _call("POST", "/api/chat").status_code == 200
    assert model_calls


@pytest.mark.parametrize("role", ["trainer", "admin"])
def test_current_staff_pass_without_an_approved_row(role, account, model_calls):
    account["supervisor"].return_value = {"email": "stu@test.com", "role": role}
    assert _call("POST", "/api/chat", role).status_code == 200
    assert model_calls


def test_the_built_in_admin_passes_without_any_row(account, model_calls, monkeypatch):
    monkeypatch.setenv("SUPER_ADMIN_EMAIL", " Stu@Test.com ")
    assert _call("POST", "/api/chat", "admin").status_code == 200
    assert model_calls


def test_someone_promoted_since_they_signed_in_passes(account, model_calls):
    """Their token still says student, and staff need no approved row."""
    account["supervisor"].return_value = {"email": "stu@test.com", "role": "trainer"}
    assert _call("POST", "/api/chat").status_code == 200
    assert model_calls


def test_removed_staff_who_are_approved_students_pass(account, model_calls):
    account["linked"].return_value = {"email": "stu@test.com"}
    assert _call("POST", "/api/chat", "trainer").status_code == 200
    assert model_calls


def test_removed_staff_with_no_approved_row_are_refused(account, model_calls):
    assert _call("POST", "/api/chat", "admin").status_code == 403
    assert not model_calls


# ── a lookup that fails is not an answer ─────────────────────────────────────────

@pytest.mark.parametrize("role,broken", [
    ("student", "linked"), ("student", "consent"), ("student", "approved"),
    ("student", "supervisor"), ("trainer", "consent"), ("trainer", "supervisor"),
])
def test_a_failed_lookup_lets_the_request_through_and_says_so(role, broken, account, model_calls, caplog):
    account[broken].side_effect = RuntimeError("supabase down")
    assert _call("POST", "/api/chat", role).status_code == 200
    assert model_calls
    assert "ai access" in caplog.text


def test_a_lookup_that_hangs_lets_the_request_through(account, model_calls, caplog):
    import asyncio

    async def _hang(_student_id):
        await asyncio.sleep(30)

    account["linked"].side_effect = _hang
    with patch("tools.shared.jwt_utils._AI_LOOKUP_TIMEOUT_S", 0.05):
        assert _call("POST", "/api/chat").status_code == 200
    assert model_calls
    assert "ai access" in caplog.text
