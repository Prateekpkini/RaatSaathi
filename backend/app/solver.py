"""Whole-family allocation on a single read-only snapshot."""

from functools import lru_cache

MAX_FAMILIES = 8
MAX_SITES = 3
FRESH_SECONDS = 15 * 60
ZONES = {
    "Orchid Gate": {"A": 4, "B": 7},
    "Silver Lane": {"A": 3, "B": 10},
    "Juniper Park": {"A": 5, "B": 11},
    "East Arcade": {"A": 9, "B": 3},
    "Market Row": {"A": 6, "B": 6},
}


def allocate(sizes, limits, times, mode="joint"):
    """Column order is shelter ID order. None means an ineligible edge."""
    if len(sizes) > MAX_FAMILIES or len(limits) > MAX_SITES:
        raise ValueError("Use at most 8 families and 3 shelters")
    missing = len(limits)
    options = [
        tuple(j for j, cost in enumerate(row) if cost is not None) for row in times
    ]
    if mode in ("nearest", "largest"):
        free = list(limits)
        choices = [missing] * len(sizes)
        order = range(len(sizes))
        if mode == "largest":
            order = sorted(order, key=lambda i: -sizes[i])
        for i in order:
            ranked = sorted(options[i], key=lambda j: (times[i][j], j))
            for j in ranked:
                if sizes[i] <= free[j]:
                    choices[i] = j
                    free[j] -= sizes[i]
                    break
        return tuple(choices)
    if mode != "joint":
        raise ValueError("Unknown allocation rule")

    @lru_cache(None)
    def best(i, free):
        if i == len(sizes):
            return 0, 0, 0, ()
        # Minimise negative people, negative groups, minutes, then assignment IDs.
        people, groups, minutes, tail = best(i + 1, free)
        winner = (people, groups, minutes, (missing,) + tail)
        for j in options[i]:
            if free[j] < sizes[i]:
                continue
            after = list(free)
            after[j] -= sizes[i]
            people, groups, minutes, tail = best(i + 1, tuple(after))
            candidate = (
                people - sizes[i],
                groups - 1,
                minutes + times[i][j],
                (j,) + tail,
            )
            winner = min(winner, candidate)
        return winner

    return best(0, tuple(limits))[3]


def inventory(state, now):
    sites = {}
    for key, site in sorted(state["sites"].items()):
        held = sum(
            f["size"]
            for f in state["families"]
            if f.get("site") == key and f["status"] == "held"
        )
        balance = site["capacity"] - site["occupied"] - held
        sites[key] = dict(
            site,
            held=held,
            free=max(0, balance),
            over=max(0, -balance),
            stale=now >= site["reported"] + FRESH_SECONDS,
        )
    return sites


def exclusion(family, key, site):
    if not family["consent"]:
        return "Consent required"
    if not site["open"]:
        return "Closed"
    if site["stale"]:
        return "Report overdue"
    if not site["suitable"]:
        return "Unsuitable for families"
    if family["access"] and not site["access"]:
        return "Step-free access required"
    if key in family["declined"]:
        return "Declined by caretaker"
    return None


def proposals(state, sites):
    families = sorted(state["families"], key=lambda f: f["id"])
    waiting = [f for f in families if f["status"] == "pending"]
    names = list(sites)
    # Outstanding offers constrain this preview only. Actual free counts
    # change on acceptance. Competing offers are confined to the race fixture.
    available = [
        max(
            0,
            site["free"]
            - sum(
                f["size"]
                for f in families
                if f["status"] == "offered" and f["site"] == key
            ),
        )
        for key, site in sites.items()
    ]
    sizes = [f["size"] for f in waiting]
    measured = state.get("roadTimes")

    def minutes(f, site):
        if measured is None:
            return ZONES[f["zone"]][site]
        duration = measured.get(f["id"], {}).get(site)
        return None if duration is None else duration / 60

    def reason(f, key, site):
        return exclusion(f, key, site) or (
            "Step-free access unknown at this directory site"
            if measured is not None and f["access"]
            else "Road estimate unavailable"
            if minutes(f, key) is None
            else None
        )

    costs = [
        [None if reason(f, k, s) else minutes(f, k) for k, s in sites.items()]
        for f in waiting
    ]

    def plan(mode):
        choices = allocate(sizes, available, costs, mode)
        assigned = {f["id"]: f["site"] for f in families if f["status"] != "pending"}
        remaining = dict(zip(names, available))
        reasons = {}
        for f, j, row in zip(waiting, choices, costs):
            if j == len(names):
                why = [reason(f, k, s) for k, s in sites.items()]
                reasons[f["id"]] = (
                    " · ".join(dict.fromkeys(why))
                    if all(why)
                    else "No room together at an eligible shelter"
                    if not any(
                        c is not None and available[i] >= f["size"]
                        for i, c in enumerate(row)
                    )
                    else "No room together in this plan"
                )
            else:
                assigned[f["id"]] = names[j]
                remaining[names[j]] -= f["size"]
        matched = [f for f in families if f["id"] in assigned]
        return dict(
            assigned=assigned,
            remaining=remaining,
            reasons=reasons,
            people=sum(f["size"] for f in matched),
            minutes=round(sum(minutes(f, assigned[f["id"]]) or 0 for f in matched), 1),
        )

    nearest, joint = plan("nearest"), plan("joint")
    words = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight"]
    explanation = ""
    if joint["people"] > nearest["people"]:
        for f in waiting:
            before = nearest["assigned"].get(f["id"])
            after = joint["assigned"].get(f["id"])
            others = [g for g in waiting if joint["assigned"].get(g["id"]) == before]
            if before and after and before != after and len(others) >= 2:
                n = sites[before]["free"]
                count = words[n] if n < len(words) else str(n)
                explanation = (
                    f"Moving the family of {words[f['size']]} to {after} "
                    f"leaves {count} places together at {before}."
                )
                break
    return dict(nearest=nearest, joint=joint, explanation=explanation)
