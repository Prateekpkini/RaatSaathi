from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from backend.app.api import create_app
from backend.app.delhi import PICKUPS, SHELTERS
from backend.app.routing import Router, RouteUnavailable, key
from backend.app.store import SQLite


def no_transport(_url):
    raise AssertionError("Unexpected outbound request")


def test_saved_routes_and_geographic_plan(tmp_path):
    router = Router(transport=no_transport)
    assert len(router.saved) == 6
    for _, origin in list(PICKUPS.values())[:3]:
        for code in ("113", "117"):
            stop = SHELTERS[code]["point"]
            row = router.route(origin, stop)
            assert row["origin"] == list(origin) and row["destination"] == list(stop)
            assert row["saved"] and row["mode"] == "driving"
            assert row["meters"] > 0 and row["seconds"] > 0
            assert row["geometry"]["type"] == "LineString"
            assert row["steps"][0]["type"] == "depart"
            assert row["steps"][-1]["type"] == "arrive"

    client = TestClient(create_app(SQLite(tmp_path / "routes.sqlite"), router=router))
    board = client.post("/api/sessions").json()
    prefix = f"/api/sessions/{board['id']}"
    assert client.get(prefix + "/routes/F01/117").status_code == 200
    assert client.get(prefix + "/routes/F01/036").status_code == 404
    assert client.get(prefix + "/routes/F99/117").status_code == 404

    def act(b, kind, **fields):
        return client.post(
            prefix + "/actions",
            json=dict(version=b["version"], kind=kind, key=str(uuid4()), **fields),
        )

    measured = act(board, "road-times").json()
    assert (
        measured["roadTimes"]["F01"]["B"]
        == router.route(PICKUPS["Orchid Gate"][1], SHELTERS["117"]["point"])["seconds"]
    )
    assert measured["plans"]["joint"]["people"] == 7
    assert measured["plans"]["joint"]["minutes"] != board["plans"]["joint"]["minutes"]
    edited = act(measured, "pickup", family="F01", point=[77.23, 28.64]).json()
    assert "roadTimes" not in edited
    assert client.get(prefix + "/routes/F01/117").status_code == 503
    assert act(edited, "road-times").status_code == 503


def test_fixed_route_url_and_failed_route_is_not_a_snapshot():
    calls = []

    def offline(url):
        calls.append(url)
        return {"code": "NoRoute"}

    router = Router("https://routes.example.invalid/drive", transport=offline)
    origin, stop = (77.2445, 28.65), SHELTERS["113"]["point"]
    assert key(origin, stop) not in router.saved
    with pytest.raises(RouteUnavailable, match="No routable"):
        router.route(origin, stop)
    assert calls == [
        "https://routes.example.invalid/drive/route/v1/driving/77.2445,28.65;77.2361046,28.6518361?overview=full&geometries=geojson&steps=true&radiuses=500;500"
    ]
    with pytest.raises(ValueError, match="fixed HTTPS"):
        Router("https://user:pass@example.invalid")
