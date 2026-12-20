import hashlib
import os
import time
from typing import Literal
from uuid import UUID, uuid4

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from mangum import Mangum

from .delhi import REFERENCE, SHELTERS
from .domain import Action, Problem, apply, expire, seed, view
from .store import repository


def create_app(store, clock=time.time):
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
