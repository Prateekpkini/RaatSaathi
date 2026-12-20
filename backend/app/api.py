import hashlib
import os
import time
from typing import Literal
from uuid import UUID, uuid4

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from mangum import Mangum

from .delhi import REFERENCE, SHELTERS, destinations, pickup
from .domain import Action, Problem, apply, expire, log, seed, view
from .routing import RouteUnavailable, configured_router
from .solver import exclusion, inventory
from .store import repository


def create_app(store, clock=time.time, router=None):
    router = router or configured_router()
    app = FastAPI(title="RaatSaathi", docs_url=None, redoc_url=None, openapi_url=None)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[os.getenv("ALLOWED_ORIGIN", "http://127.0.0.1:5173")],
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type"],
    )

    @app.middleware("http")
    async def bounds(request: Request, call_next):
        if request.method == "POST":
            length = request.headers.get("content-length", "0")
            if (
                not length.isdecimal()
                or int(length) > 4096
                or len(await request.body()) > 4096
            ):
                return JSONResponse({"detail": "Request too large"}, 413)
        context = request.scope.get("aws.context")
        rid = getattr(context, "aws_request_id", None) or str(uuid4())
        request.state.rid = rid
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
        response.headers["X-Request-Id"] = rid
        return response

    @app.exception_handler(Problem)
    async def handle(request, error):
        return JSONResponse(
            {"detail": error.message, "requestId": request.state.rid}, error.status
        )

    def respond(request, sid, state, now):
        return dict(
            **view(state, now + state["offset"]),
            id=str(sid),
            runtime=store.label,
            requestId=request.state.rid,
        )

    def load(sid):
        for _ in range(5):
            state = store.read(str(sid))
            if state is None:
                raise Problem("Demo expired. Start a new scenario.", 404)
            now = int(clock())
            if not expire(state, now + state["offset"]):
                return state, now
            state["version"] += 1
            if store.save(str(sid), state, state["version"] - 1):
                return state, now
        raise Problem("Busy scenario. Please refresh.")

    @app.get("/api/delhi/directory")
    def directory():
        return list(SHELTERS.values())

    @app.get("/api/delhi/directory/{code}/reference")
    def contacts(code: str):
        if code not in REFERENCE:
            raise Problem("Directory record unavailable", 404)
        return REFERENCE[code]

    @app.post("/api/sessions", status_code=201)
    def start(request: Request, fixture: Literal["default", "claims"] = "default"):
        sid = str(uuid4())
        now = int(clock())
        state = seed(now, fixture)
        if not store.save(sid, state, None):
            raise Problem("Please retry starting the demo")
        return respond(request, sid, state, now)

    @app.get("/api/sessions/{sid}")
    def get(request: Request, sid: UUID):
        return respond(request, sid, *load(sid))

    @app.post("/api/sessions/{sid}/plan")
    def plan(request: Request, sid: UUID):
        # Both alternatives are always calculated from this one revision.
        return respond(request, sid, *load(sid))

    @app.get("/api/sessions/{sid}/routes/{family_id}/{code}")
    def route(sid: UUID, family_id: str, code: str):
        state, now = load(sid)
        family = next((f for f in state["families"] if f["id"] == family_id), None)
        site = next(
            (key for key, selected in destinations(state).items() if selected == code),
            None,
        )
        if not family or not site:
            raise Problem("Route endpoints changed. Refresh the demo.", 404)
        if not family["consent"]:
            raise Problem("This family has no consent for a route", 409)
        try:
            result = router.route(pickup(family)["point"], SHELTERS[code]["point"])
        except RouteUnavailable as exc:
            raise Problem(str(exc), 503) from exc
        site_state = inventory(state, now + state["offset"])[site]
        eligible = (
            not exclusion(family, site, site_state)
            and not family["access"]
            and site_state["free"] >= family["size"]
            and not any(
                s["over"] for s in inventory(state, now + state["offset"]).values()
            )
        )
        return dict(result, family=family_id, shelter=code, eligible=eligible)

    @app.post("/api/sessions/{sid}/actions")
    def act(request: Request, sid: UUID, action: Action):
        state, now = load(sid)
        key = str(action.key)
        fingerprint = hashlib.sha256(action.model_dump_json().encode()).hexdigest()
        if key in state["keys"]:
            if state["keys"][key] != fingerprint:
                raise Problem("This retry key belongs to a different action")
            return respond(request, sid, state, now)
        if state["version"] != action.version:
            raise Problem(
                "Another update took priority. Review the refreshed capacity."
            )
        if action.kind == "road-times":
            if state["sent"]:
                raise Problem(
                    "Resolve outstanding proposals before changing the travel model."
                )
            try:
                matrix = router.matrix(state)
            except RouteUnavailable as exc:
                raise Problem(str(exc), 503) from exc
            state["roadTimes"] = matrix
            log(
                state,
                now + state["offset"],
                "Coordinator",
                "Recalculated using estimated driving times",
            )
        else:
            apply(state, action, now)
        state["keys"][key] = fingerprint
        state["keys"] = dict(list(state["keys"].items())[-64:])
        state["version"] += 1
        if not store.save(str(sid), state, action.version):
            current, now = load(sid)
            if current["keys"].get(key) == fingerprint:
                return respond(request, sid, current, now)
            raise Problem(
                "Another update took priority. Review the refreshed capacity."
            )
        return respond(request, sid, state, now)

    return app


app = create_app(repository())
handler = Mangum(app, lifespan="off")
