"""The only proposal event sink. It has no delivery configuration or transport."""


def record_proposal(events, now, offers, mode):
    events.insert(
        0,
        {
            "at": now,
            "actor": "Coordinator",
            "message": f"Simulation only · No message sent · {len(offers)} proposals ({mode})",
        },
    )
    del events[24:]
