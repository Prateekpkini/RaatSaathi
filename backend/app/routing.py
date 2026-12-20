"""Driving estimates only. This module cannot address a person or facility."""

from collections import OrderedDict
from datetime import date
import json
from math import isfinite
import os
from threading import Lock
from time import monotonic, sleep
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

from .delhi import DATA, SHELTERS, destinations, pickup

DEMO = "https://routing.openstreetmap.de/routed-car"
DATASET_REVISION = "dusib-2026-12-20"
MODE = "driving"
LIMIT = 1_500_000


class RouteUnavailable(Exception):
    pass


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def coordinate(point):
    return ",".join(f"{value:.7f}".rstrip("0").rstrip(".") for value in point)


def key(origin, destination):
    return f"{DATASET_REVISION}/{MODE}/{coordinate(origin)};{coordinate(destination)}"


def checked_number(value):
    if not isinstance(value, (int, float)) or not isfinite(value) or value < 0:
        raise RouteUnavailable("Invalid route estimate")
    return value


def checked_point(point):
    if not isinstance(point, (tuple, list)) or len(point) != 2:
        raise RouteUnavailable("Invalid route coordinate")
    lng, lat = point
    if not (76.7 <= lng <= 77.6 and 28.1 <= lat <= 29.1):
        raise RouteUnavailable("Route left the supported region")
    return list(point)


def clean_route(raw, origin, destination, source):
    route = raw["routes"][0]
    shape = route["geometry"]
    if shape["type"] != "LineString" or not 2 <= len(shape["coordinates"]) <= 7000:
        raise RouteUnavailable("No usable road geometry")
    steps = []
    for leg in route["legs"]:
        for step in leg["steps"]:
            turn = step["maneuver"]
            steps.append(
                {
                    "type": str(turn["type"])[:32],
                    "modifier": str(turn.get("modifier", ""))[:24],
                    "road": str(step.get("name", ""))[:100],
                    "exit": turn.get("exit"),
                    "meters": checked_number(step["distance"]),
                    "point": checked_point(turn["location"]),
                }
            )
    waypoints = raw["waypoints"]
    if len(waypoints) != 2 or not steps or len(steps) > 180:
        raise RouteUnavailable("Route is missing waypoints or directions")
    return {
        "origin": list(origin),
        "destination": list(destination),
        "mode": MODE,
        "source": source,
        "measuredOn": date.today().isoformat(),
        "saved": False,
        "meters": checked_number(route["distance"]),
        "seconds": checked_number(route["duration"]),
        "geometry": {
            "type": "LineString",
            "coordinates": [checked_point(p) for p in shape["coordinates"]],
        },
        "snaps": [
            {
                "point": checked_point(w["location"]),
                "meters": checked_number(w["distance"]),
            }
            for w in waypoints
        ],
        "steps": steps,
    }


class Router:
    def __init__(self, host="", transport=None):
        self.host = host.rstrip("/")
        parts = urlsplit(self.host)
        if self.host and (
            parts.scheme != "https"
            or not parts.hostname
            or parts.username
            or parts.password
            or parts.query
            or parts.fragment
        ):
            raise ValueError("ROUTE_SERVICE must be a fixed HTTPS OSRM base URL")
        self.name = "FOSSGIS OSRM" if self.host == DEMO else "Configured OSRM"
        self.transport = transport or self.download
        self.gate = Lock()
        self.next_request = 0
        self.cache = OrderedDict()
        saved = DATA / "delhi_routes.json"
        self.saved = (
            json.loads(saved.read_text(encoding="utf-8")) if saved.exists() else {}
        )

    @staticmethod
    def download(url):
        request = Request(
            url,
            headers={
                "User-Agent": "RaatSaathi-Delhi-Demo/1.0 (+https://github.com/Prateekpkini/RaatSaathi)",
                "Accept": "application/json",
            },
        )
        try:
            with build_opener(NoRedirect()).open(request, timeout=3) as response:
                payload = response.read(LIMIT + 1)
            if len(payload) > LIMIT:
                raise RouteUnavailable("Route response exceeded the demo limit")
            return json.loads(payload)
        except (OSError, HTTPError, URLError, ValueError) as exc:
            raise RouteUnavailable("Route unavailable · Retry") from exc

    def upstream(self, service, suffix):
        if not self.host:
            raise RouteUnavailable(
                "No saved route for these endpoints. Live routing is unavailable."
            )
        delay = max(0, self.next_request - monotonic())
        if delay:
            sleep(delay)
        self.next_request = monotonic() + 1.1
        raw = self.transport(f"{self.host}/{service}/v1/{MODE}/{suffix}")
        if raw.get("code") != "Ok":
            raise RouteUnavailable("No routable driving journey for these endpoints")
        return raw

    def read(self, cache_key):
        item = self.cache.get(cache_key)
        if item:
            expires, value = item
            if monotonic() < expires:
                self.cache.move_to_end(cache_key)
                return value
            del self.cache[cache_key]
        return self.saved.get(cache_key)

    def remember(self, cache_key, result):
        self.cache[cache_key] = (monotonic() + 3600, result)
        if len(self.cache) > 128:
            self.cache.popitem(last=False)
        return result

    def route(self, origin, destination):
        cache_key = key(origin, destination)
        if not self.gate.acquire(timeout=4):
            raise RouteUnavailable("Routing is busy · Retry")
        try:
            hit = self.read(cache_key)
            if hit is not None:
                return hit
            query = "overview=full&geometries=geojson&steps=true&radiuses=500;500"
            raw = self.upstream(
                "route", f"{coordinate(origin)};{coordinate(destination)}?{query}"
            )
            return self.remember(
                cache_key, clean_route(raw, origin, destination, self.name)
            )
        except (KeyError, IndexError, TypeError, ValueError) as exc:
            raise RouteUnavailable("Provider returned incomplete directions") from exc
        finally:
            self.gate.release()

    def matrix(self, state):
        families = [
            f for f in state["families"] if f["status"] != "pending" or f["consent"]
        ]
        origins = [pickup(f)["point"] for f in families]
        places = destinations(state)
        stops = [SHELTERS[code]["point"] for code in places.values()]
        if not families:
            return {}
        if not self.gate.acquire(timeout=4):
            raise RouteUnavailable("Routing is busy · Retry")
        try:
            matrix_key = (
                DATASET_REVISION
                + "/matrix/"
                + ";".join(map(coordinate, origins + stops))
            )
            times = self.read(matrix_key)
            if times is None:
                hits = [
                    [self.read(key(origin, stop)) for stop in stops]
                    for origin in origins
                ]
                if all(all(row) for row in hits):
                    times = [[r["seconds"] for r in row] for row in hits]
                else:
                    n = len(origins)
                    s = ";".join(str(i) for i in range(n))
                    d = ";".join(str(i) for i in range(n, n + len(stops)))
                    coords = ";".join(map(coordinate, origins + stops))
                    radiuses = ";".join(["500"] * (n + len(stops)))
                    raw = self.upstream(
                        "table",
                        f"{coords}?sources={s}&destinations={d}&radiuses={radiuses}",
                    )
                    times = [
                        [checked_number(t) if t is not None else None for t in row]
                        for row in raw["durations"]
                    ]
                    if len(times) != n or any(len(row) != len(stops) for row in times):
                        raise RouteUnavailable(
                            "Provider returned an incomplete travel matrix"
                        )
                self.remember(matrix_key, times)
            return {
                f["id"]: dict(zip(places, row, strict=True))
                for f, row in zip(families, times, strict=True)
            }
        except (KeyError, TypeError, ValueError) as exc:
            raise RouteUnavailable(
                "Provider returned an incomplete travel matrix"
            ) from exc
        finally:
            self.gate.release()


def configured_router():
    host = os.getenv("ROUTE_SERVICE", "").strip()
    if (
        not host
        and os.getenv("RAATSAATHI_DEMO_ROUTING") == "1"
        and not os.getenv("AWS_LAMBDA_FUNCTION_NAME")
    ):
        host = DEMO
    if os.getenv("AWS_LAMBDA_FUNCTION_NAME") and host == DEMO:
        raise ValueError(
            "The public demo routing host is for single-process local use only"
        )
    return Router(host)
