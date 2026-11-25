"""A module-level TestClient must not carry one test's login cookie into the next test.

Most API test files share one ``client = TestClient(app)`` and give each request its
identity with a per-request ``cookies=_auth_cookie(...)``. A login test leaves the
server's ``eyebot_token`` in the client's jar, so every later request carries TWO
``eyebot_token`` cookies. Which one the app reads depends on the order the HTTP client
writes them: Starlette 1.10's TestClient (httpx2) puts the per-request cookie first and
the jar's last, Starlette keeps the last duplicate, and a test asking as ``stu_9`` was
served as the earlier test's ``stu_001``.

These two tests run in file order: the first leaves a cookie behind, the second
checks that ``tests/conftest.py`` emptied the jar before it started.
"""
from fastapi import FastAPI
from fastapi.testclient import TestClient

client = TestClient(FastAPI())


def test_a_test_leaves_a_cookie_in_the_shared_jar():
    client.cookies.set("eyebot_token", "left-behind")
    assert len(client.cookies.jar) == 1


def test_the_next_test_starts_with_an_empty_jar():
    assert len(client.cookies.jar) == 0
