from unittest.mock import patch
from uuid import uuid4

from fastapi.testclient import TestClient

from backend.app.api import create_app
from backend.app.delhi import SHELTERS, REFERENCE
from backend.app.store import SQLite


def test_directory_and_internal_proposals(tmp_path):
    with patch(
        "socket.create_connection",
        side_effect=AssertionError("Unexpected outbound connection"),
    ):
        client = TestClient(create_app(SQLite(tmp_path / "delhi.sqlite")))
        rows = client.get("/api/delhi/directory").json()
        assert {row["nsCode"] for row in rows} == set(SHELTERS) == set(REFERENCE)
        assert len(rows) == 15
        for row in rows:
            code = row["nsCode"]
            assert row["sourceUrl"].endswith(f"nsid={int(code)}")
            assert len(code) == 3 and 77 < row["point"][0] < 78
            assert 28 < row["point"][1] < 29
            assert "agencyEmail" not in row and "agencyPhone" not in row
            assert (
                client.get(f"/api/delhi/directory/{code}/reference").json()[
                    "controlRoom"
                ]
                == "14461"
            )

        b = client.post("/api/sessions").json()
        endpoint = f"/api/sessions/{b['id']}/actions"

        def act(board, kind, **fields):
            return client.post(
                endpoint,
                json=dict(
                    version=board["version"], key=str(uuid4()), kind=kind, **fields
                ),
            )

        assert b["geography"]["destinations"] == {"A": "113", "B": "117"}
        assert (
            b["plans"]["nearest"]["people"] == 5 and b["plans"]["joint"]["people"] == 7
        )
        assert act(b, "pickup", family="F01", point=[28.65, 77.23]).status_code == 422
        assert act(b, "send", mode="joint", recipient="test.invalid").status_code == 422
        p = act(b, "pickup", family="F02", point=[77.23, 28.64]).json()
        assert p["geography"]["pickups"]["F02"]["point"] == [77.23, 28.64]
        assert p["geography"]["pickups"]["F01"] == b["geography"]["pickups"]["F01"]
        p = act(p, "destination", site="B", shelter="233").json()
        p = act(p, "send", mode="joint").json()
        assert "No message sent" in p["events"][0]["message"]
        p = act(p, "accept", family="F01", site="B").json()
        assert p["families"][0]["status"] == "held"
        assert act(p, "destination", site="B", shelter="117").status_code == 409
        assert "@gmail.com" not in str(p) and "14461" not in str(p["geography"])
        p = act(p, "reset").json()
        assert p["geography"] == b["geography"]
