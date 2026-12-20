"""Capture six public-road estimates for the synthetic Delhi demo, at <= 1 req/sec."""

import json
from backend.app.delhi import DATA, DESTINATIONS, PICKUPS, SHELTERS
from backend.app.routing import Router, DEMO, key


def main():
    router = Router(DEMO)
    saved = {}
    # Actually query OSRM when refreshing the snapshot.
    router.saved = {}
    for _, origin in list(PICKUPS.values())[:3]:
        for code in DESTINATIONS.values():
            stop = SHELTERS[code]["point"]
            result = router.route(origin, stop)
            result["saved"] = True
            saved[key(origin, stop)] = result
            print(
                code,
                result["meters"],
                result["seconds"],
                [w["meters"] for w in result["snaps"]],
            )
    target = DATA / "delhi_routes.json"
    target.write_text(
        json.dumps(saved, separators=(",", ":"), ensure_ascii=False) + "\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    main()
