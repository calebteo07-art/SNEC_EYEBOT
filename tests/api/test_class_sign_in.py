"""A class on one Wi-Fi can all sign in.

Before sign-in the only thing to count by is the address, and a hospital's Wi-Fi is one
address. Five sign-ins a minute was the limit for the whole room, so in the first minutes of
a lesson most of the class was refused. The tight limit now belongs to each account from each
address, with a high ceiling for the address itself.
"""
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

from tools.api.server import app

_ROUTES = {
    "/api/auth/login": (5, {"password": "guess"}),
    "/api/auth/request-reset": (3, {}),
    "/api/auth/reset-password": (5, {"otp": "123456", "new_password": "longenough"}),
}
each_route = pytest.mark.parametrize("route", _ROUTES)


@pytest.fixture(autouse=True)
def _nobody_is_approved():
    """Every try is refused before the password check, so only the limit is being tested."""
    with patch("tools.shared.db.get_approved", new=AsyncMock(return_value=None)), \
         patch("tools.shared.db.get_supervisor", new=AsyncMock(return_value=None)), \
         patch("tools.shared.db.insert_audit_event", new=AsyncMock()), \
         patch("tools.api.routers.auth.verify_and_consume_otp", return_value=False):
        yield


def _try(route, who, address="203.0.113.7"):
    return TestClient(app).post(route, json={"email": f"{who}@test.com", **_ROUTES[route][1]},
                                headers={"X-Forwarded-For": address})


@each_route
def test_a_whole_class_is_let_in_from_one_address(route):
    assert 429 not in [_try(route, f"student{n}").status_code for n in range(40)]


@each_route
def test_one_account_is_still_guarded_and_told_what_to_do(route):
    allowed = _ROUTES[route][0]
    tries = [_try(route, "ada") for _ in range(allowed + 1)]
    assert [t.status_code == 429 for t in tries] == [False] * allowed + [True]
    assert "wait a minute" in tries[-1].json()["detail"].lower()
    assert _try(route, " Ada").status_code == 429, "the same account, typed another way"
    assert _try(route, "ben").status_code != 429, "a neighbour must not be locked out with them"
    assert _try(route, "ada", "198.51.100.4").status_code != 429, "nor the real owner, elsewhere"


@each_route
def test_one_address_cannot_try_accounts_without_end(route):
    assert 429 in [_try(route, f"guess{n}").status_code for n in range(101)]
