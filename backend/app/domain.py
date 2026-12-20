import secrets
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from .delhi import Point, SHELTERS, destinations, geography
from .simulation import record_proposal
from .solver import MAX_FAMILIES, ZONES, FRESH_SECONDS, exclusion, inventory, proposals

HOLD_SECONDS = 600


class Problem(Exception):
    def __init__(self, message, status=409):
        self.message = message
        self.status = status


class Entry(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    size: int = Field(ge=1, le=8)
    zone: str = Field(max_length=30)
    access: bool
    consent: bool
    pickup: Point | None = None


class Action(BaseModel):
    model_config = ConfigDict(extra="forbid")
    key: UUID
    version: int = Field(ge=1, strict=True)
    kind: Literal[
        "add",
        "edit",
        "send",
        "cancel",
        "accept",
        "decline",
        "arrive",
        "walk",
        "refresh",
        "stale",
        "advance",
        "reset",
        "limited",
        "resolve",
        "pickup",
        "destination",
        "fixture-times",
        "road-times",
    ]
    family: str | None = Field(None, pattern=r"^F0[1-8]$")
    site: Literal["A", "B"] | None = None
    mode: Literal["joint", "nearest"] | None = None
    entry: Entry | None = None
    code: str | None = Field(None, pattern=r"^[0-9]{6}$")
    point: Point | None = None
    shelter: str | None = Field(None, pattern=r"^[0-9]{3}$")


def log(state, now, actor, message):
    events = state["events"]
    events.insert(0, dict(at=now, actor=actor, message=message))
    del events[24:]


def seed(now, fixture="default"):
    sites = {
        "A": dict(name="Lantern House", capacity=4, access=True),
        "B": dict(name="Neem Hall", capacity=3, access=False),
    }
    sizes = [3, 2, 2]
    if fixture == "claims":
        sites.pop("B")
        sites["A"]["capacity"] = 3
        sizes = [3, 3]
    for s in sites.values():
        s.update(
            reported=now, occupied=0, walkins=0, open=True, suitable=True, overdue=False
        )
    families = [
        dict(
            id=f"F{i:02}",
            size=n,
            zone=zone,
            access=fixture == "limited",
            consent=True,
            status="pending",
            declined=[],
        )
        for i, (n, zone) in enumerate(zip(sizes, ZONES), 1)
    ]
    if fixture == "claims":
        for f in families:
            f.update(site="A", status="offered")
    state = dict(
        families=families,
        sites=sites,
        offset=0,
        version=1,
        events=[],
        keys={},
        fixture=fixture,
        sent=None,
    )
    log(
        state,
        now,
        "Demo",
        "Opened isolated claims test"
        if fixture == "claims"
        else "Step-free fixture loaded"
        if fixture == "limited"
        else "Three requests received",
    )
    return state


def release(family):
    family["status"] = "pending"
    for field in ("site", "code", "expires"):
        family.pop(field, None)


def withdraw(state, now):
    for f in state["families"]:
        if f["status"] == "offered":
            release(f)
    if state["sent"]:
        log(state, now, "System", "Inputs changed · outstanding proposals withdrawn")
    state["sent"] = None


def expire(state, now):
    changed = False
    for f in state["families"]:
        if f["status"] == "held" and now >= f["expires"]:
            log(state, now, "System", f"{f['id']} hold expired at {f['site']}")
            release(f)
            changed = True
    for key, s in state["sites"].items():
        if not s["overdue"] and now >= s["reported"] + FRESH_SECONDS:
            s["overdue"] = True
            log(state, now, "System", f"{key} report overdue · excluded from planning")
            changed = True
    if changed:
        withdraw(state, now)
    return changed


def paused(sites):
    return any(s["over"] for s in sites.values())


def view(state, now):
    sites = inventory(state, now)
    data = {k: v for k, v in state.items() if k not in ("keys", "sites")}
    return dict(
        **data,
        now=now,
        sites=sites,
        zones=ZONES,
        paused=paused(sites),
        plans=proposals(state, sites),
        geography=geography(state),
        freshFor=FRESH_SECONDS,
    )


def apply(state, action, clock):
    kind = action.kind
    now = clock + state["offset"]
    sites = inventory(state, now)
    families = state["families"]
    family = next((f for f in families if f["id"] == action.family), None)
    site = state["sites"].get(action.site)
    if kind in ("reset", "limited"):
        fresh = seed(clock, "limited" if kind == "limited" else "default")
        state.pop("destinations", None)
        state.pop("roadTimes", None)
        fresh.update(version=state["version"], keys=state["keys"])
        state.update(fresh)
        return
    if kind == "advance":
        state["offset"] += HOLD_SECONDS + 1
        log(state, now + HOLD_SECONDS + 1, "Demo", "Advanced time by 10 min 1 sec")
    elif kind in ("pickup", "destination", "fixture-times"):
        if kind == "pickup":
            if not family or family["status"] != "pending" or not action.point:
                raise Problem("Choose a demo pickup for a pending family")
            family["pickup"] = action.point
            log(state, now, "Coordinator", f"{family['id']} simulated pickup moved")
        elif kind == "destination":
            if not site or action.shelter not in SHELTERS:
                raise Problem("Choose a valid demo slot and directory shelter", 422)
            mapping = destinations(state)
            if any(
                key != action.site and code == action.shelter
                for key, code in mapping.items()
            ):
                raise Problem("This shelter already represents another slot")
            if any(
                f.get("site") == action.site and f["status"] in ("held", "arrived")
                for f in families
            ):
                raise Problem("This slot has a hold or an arrival")
            state["destinations"] = dict(mapping, **{action.site: action.shelter})
            for group in families:
                group["declined"] = [
                    key for key in group["declined"] if key != action.site
                ]
            log(state, now, "Coordinator", f"{action.site} map destination changed")
        else:
            log(state, now, "Coordinator", "Restored simulated fixture journey times")
        state.pop("roadTimes", None)
        withdraw(state, now)
    elif kind in ("refresh", "walk", "stale", "resolve"):
        if not site:
            raise Problem("Choose a shelter", 422)
        if kind == "stale":
            site["reported"] = now - FRESH_SECONDS
        elif kind == "refresh":
            site.update(reported=now, overdue=False)
            log(state, now, "Caretaker", f"{action.site} capacity confirmed")
        else:
            if kind == "resolve":
                if not site["walkins"] or not sites[action.site]["over"]:
                    raise Problem("No walk-in conflict to resolve")
                site["walkins"] -= 1
                site["occupied"] -= 1
                message = "Caretaker confirmed a walk-in left"
            else:
                if site["walkins"] >= site["capacity"] + 1:
                    raise Problem("Resolve the capacity conflict first")
                site["occupied"] += 1
                site["walkins"] += 1
                message = "Walk-in recorded"
            withdraw(state, now)
            log(state, now, "Caretaker", f"{action.site} · {message}")
    elif kind in ("edit", "add"):
        if not action.entry or action.entry.zone not in ZONES:
            raise Problem("Choose a fictional pickup zone and 1–8 people", 422)
        if kind == "add":
            if len(families) >= MAX_FAMILIES:
                raise Problem("This demo supports up to eight families", 422)
            family = dict(id=f"F{len(families) + 1:02}", status="pending", declined=[])
            families.append(family)
        if not family or family["status"] != "pending":
            raise Problem("Only pending requests can be edited")
        withdraw(state, now)
        data = action.entry.model_dump(exclude_unset=True)
        if family.get("zone") != action.entry.zone:
            family.pop("pickup", None)
        family.update(data)
        state.pop("roadTimes", None)
        log(
            state,
            now,
            "Coordinator",
            f"{family['id']} request " + ("added" if kind == "add" else "edited"),
        )
    elif kind == "send":
        if not action.mode:
            raise Problem("Choose a plan", 422)
        if state["sent"] or paused(sites):
            raise Problem("Review active proposals or capacity conflicts first")
        assignments = proposals(state, sites)[action.mode]["assigned"]
        offers = [
            f for f in families if f["status"] == "pending" and f["id"] in assignments
        ]
        if not offers:
            raise Problem("No eligible proposals to send")
        for f in offers:
            f.update(status="offered", site=assignments[f["id"]])
        state["sent"] = action.mode
        record_proposal(state["events"], now, offers, action.mode)
    else:
        if not family or not site or family.get("site") != action.site:
            raise Problem("This request has changed. Review the latest plan.")
        ident = f"{action.family} at {action.site}"
        status = family["status"]
        if kind == "arrive":
            if status != "held":
                raise Problem("Hold expired or code already used")
            if not action.code or not secrets.compare_digest(
                action.code, family["code"]
            ):
                raise Problem("Incorrect arrival code. Check the six digits.", 422)
            site["occupied"] += family["size"]
            family.update(status="arrived")
            del family["code"], family["expires"]
            log(state, now, "Caretaker", f"{ident} checked in")
        elif kind == "cancel" and status in ("held", "offered"):
            release(family)
            withdraw(state, now)
            log(
                state,
                now,
                "Coordinator",
                f"Cancelled {ident} · review pending requests",
            )
        elif status != "offered":
            raise Problem("This proposal is no longer awaiting approval")
        elif kind == "accept":
            current = sites[action.site]
            if (
                paused(sites)
                or exclusion(family, action.site, current)
                or family["size"] > current["free"]
            ):
                raise Problem("Capacity or eligibility changed. Review this shelter.")
            code = f"{secrets.randbelow(1000000):06}"
            while any(f.get("code") == code for f in families):
                code = f"{secrets.randbelow(1000000):06}"
            family.update(status="held", code=code, expires=now + HOLD_SECONDS)
            log(
                state,
                now,
                "Caretaker",
                f"Held {family['size']} places for {ident} · 10 min",
            )
        elif kind == "decline":
            family["declined"].append(action.site)
            release(family)
            withdraw(state, now)
            log(state, now, "Caretaker", f"Declined {ident} · excluded this pairing")
        else:
            raise Problem("Action unavailable")
        if not any(f["status"] == "offered" for f in families):
            state["sent"] = None
    expire(state, clock + state["offset"])
