from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from backend.app.api import create_app
from backend.app.store import SQLite

ROOT = "/api/sessions"


@pytest.fixture
def demo(tmp_path):
    clock = [10000]
    store = SQLite(tmp_path / "test.db")
    client = TestClient(create_app(store, lambda: clock[0]))
    board = client.post(ROOT).json()
    return client, clock, board


def url(b):
    return ROOT + "/" + b["id"]


def act(c, b, kind, status=200, **fields):
    body = {"key": str(uuid4()), "version": b["version"], "kind": kind, **fields}
    result = c.post(url(b) + "/actions", json=body)
    assert result.status_code == status, result.text
    return result.json()


def hold(c, b):
    b = act(c, b, "send", mode="joint")
    return act(c, b, "accept", family="F01", site="B")


def test_preview_independence_and_persistence(demo):
    c, _, b = demo
    other = c.post(ROOT).json()
    for _ in range(2):
        current = c.post(url(b) + "/plan").json()
        assert current["sites"] == b["sites"]
        assert current["version"] == 1
        assert current["requestId"] != b["requestId"]
    b = act(c, b, "walk", site="A")
    assert c.get(url(other)).json()["sites"]["A"]["free"] == 4
    assert c.get(url(b)).json()["sites"]["A"]["free"] == 3
    assert c.get(ROOT + "/" + str(uuid4())).status_code == 404


def test_walk_and_stale_conflicts(demo):
    c, clock, b = demo
    sent = act(c, b, "send", mode="joint")
    assert sent["sites"]["A"]["free"] == 4
    assert sent["plans"]["joint"]["remaining"] == {"A": 0, "B": 0}
    after = act(c, sent, "walk", site="A")
    assert after["plans"]["joint"]["people"] == 5
    assert all(f["status"] == "pending" for f in after["families"])
    act(c, sent, "accept", status=409, family="F02", site="A")
    clock[0] += 900
    act(c, after, "send", mode="joint", status=409)
    expired = c.get(url(b)).json()
    assert expired["plans"]["joint"]["people"] == 0
    fresh = act(c, expired, "refresh", site="A")
    assert fresh["plans"]["joint"]["people"] == 3
    stale = act(c, fresh, "stale", site="A")
    assert stale["sites"]["A"]["stale"]
    reset = act(c, stale, "reset")
    assert reset["plans"] == b["plans"] and reset["offset"] == 0
    assert reset["version"] > stale["version"]


def test_expiry_at_exact_boundary_on_write(demo):
    c, clock, b = demo
    b = hold(c, b)
    clock[0] += 599
    assert c.get(url(b)).json()["sites"]["B"]["held"] == 3
    clock[0] += 1
    act(
        c,
        b,
        "arrive",
        status=409,
        code=b["families"][0]["code"],
        family="F01",
        site="B",
    )
    expired = c.get(url(b)).json()
    assert expired["sites"]["B"]["free"] == 3
    assert "code" not in expired["families"][0]


def test_expiry_on_read_and_advance(demo):
    c, clock, b = demo
    b = hold(c, b)
    clock[0] += 600
    b = c.get(url(b)).json()
    assert b["families"][0]["status"] == "pending"
    b = act(c, hold(c, b), "advance")
    assert b["sites"]["B"]["held"] == 0
    assert b["sites"]["B"]["stale"]


def test_arrival_once_and_retry(demo):
    c, _, b = demo
    b = hold(c, b)
    code = b["families"][0]["code"]
    args = dict(family="F01", site="B")
    act(
        c, b, "arrive", status=422, code=str((int(code) + 1) % 1000000).zfill(6), **args
    )
    key = str(uuid4())
    first = act(c, b, "arrive", key=key, code=code, **args)
    retry = act(c, b, "arrive", key=key, code=code, **args)
    assert first["version"] == retry["version"]
    site = retry["sites"]["B"]
    assert (site["held"], site["occupied"], site["free"]) == (0, 3, 0)
    assert "code" not in retry["families"][0]
    act(c, first, "arrive", status=409, code=code, **args)
    act(c, first, "walk", status=409, site="B", key=key)


def test_manual_conflict_preserves_hold(demo):
    c, _, b = demo
    b = hold(c, b)
    over = act(c, b, "walk", site="B")
    assert over["paused"] and over["sites"]["B"]["over"] == 1
    assert over["families"][0] == b["families"][0]
    act(c, over, "send", status=409, mode="joint")
    resolved = act(c, over, "resolve", site="B")
    assert not resolved["paused"]
    cancelled = act(c, resolved, "cancel", family="F01", site="B")
    assert cancelled["sites"]["B"]["free"] == 3


def test_decline_access_consent_and_limit(demo):
    c, _, b = demo
    b = act(c, b, "send", mode="joint")
    act(c, b, "accept", family="F01", site="A", status=409)
    b = act(c, b, "decline", family="F01", site="B")
    assert b["plans"]["joint"]["assigned"].get("F01") != "B"
    b = act(c, b, "limited")
    assert b["plans"]["joint"]["people"] == 4
    entry = dict(size=2, zone="Silver Lane", consent=False, access=True)
    b = act(c, b, "edit", family="F02", entry=entry)
    assert "F02" in b["plans"]["joint"]["reasons"]
    for _ in range(5):
        b = act(c, b, "add", entry=entry)
    act(c, b, "add", entry=entry, status=422)


@pytest.mark.parametrize("duplicate", [True, False])
def test_simultaneous(demo, duplicate):
    c, _, _ = demo
    b = c.post(ROOT + "?fixture=claims").json()
    barrier = Barrier(2)
    key = str(uuid4())

    def claim(i):
        body = dict(
            kind="accept",
            key=key if duplicate else str(uuid4()),
            site="A",
            family="F01" if duplicate else f"F0{i}",
            version=1,
        )
        barrier.wait(timeout=5)
        return c.post(url(b) + "/actions", json=body).status_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        assert sorted(pool.map(claim, (1, 2))) == [200, 200 if duplicate else 409]
    result = c.get(url(b)).json()
    assert result["version"] == 2
    assert result["sites"]["A"]["held"] == 3


def test_invalid_and_cors(demo):
    c, _, b = demo
    entry = dict(size=1, zone="Silver Lane", access=True, consent=True)
    for bad in [
        {"size": 0},
        {"size": 9},
        {"size": True},
        {"zone": "unknown"},
        {"name": "input"},
        {"consent": "yes"},
    ]:
        act(c, b, "add", entry={**entry, **bad}, status=422)
    assert c.post(url(b) + "/actions", content="0" * 4097).status_code == 413
    assert (
        c.options(
            ROOT,
            headers={
                "Origin": "https://example.org",
                "Access-Control-Request-Method": "POST",
            },
        ).status_code
        == 400
    )
    assert c.get(url(b)).json()["version"] == 1
