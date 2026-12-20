"""Validated DUSIB snapshot and the dispatch-safe geography projection."""

import json
from pathlib import Path
from typing import Annotated

from pydantic import Field

# GeoJSON [longitude, latitude]. The rectangular bounds include every record.
WEST, SOUTH, EAST, NORTH = 76.84, 28.39, 77.36, 28.90
Point = tuple[
    Annotated[float, Field(ge=WEST, le=EAST)],
    Annotated[float, Field(ge=SOUTH, le=NORTH)],
]
DATA = Path(__file__).resolve().parent / "data"
DESTINATIONS = {"A": "113", "B": "117"}
PICKUPS = {
    "Orchid Gate": ("Delhi Gate · demo pickup", (77.24104, 28.64079)),
    "Silver Lane": ("Red Fort · demo pickup", (77.23768, 28.65529)),
    "Juniper Park": ("Chandni Chowk · demo pickup", (77.23088, 28.65616)),
    "East Arcade": ("Kashmere Gate · demo pickup", (77.22952, 28.66721)),
    "Market Row": ("Ajmeri Gate · demo pickup", (77.22519, 28.64207)),
}
PUBLIC_FIELDS = (
    "nsCode",
    "displayName",
    "officialName",
    "district",
    "purpose",
    "siteType",
    "publishedCapacity",
    "cluster",
    "sourceUrl",
    "coordinateSource",
    "sourceCheckedOn",
    "pinPrecision",
)


def load_directory(path):
    snapshot = json.loads(path.read_text(encoding="utf-8-sig"))
    meta = snapshot["metadata"]
    assert snapshot["type"] == "FeatureCollection"
    assert len(snapshot["features"]) == 15
    assert meta["checkedOn"] == "2026-12-20"
    result, reference = {}, {}
    for item in snapshot["features"]:
        props = item["properties"]
        code = item["id"]
        assert (
            isinstance(code, str)
            and len(code) == 3
            and code.isascii()
            and code.isdecimal()
        )
        assert props["nsCode"] == code and code not in result
        assert (
            props["sourceUrl"]
            == f"https://www.delhishelterboard.in/occupancy-report/ns-detail.php?nsid={int(code)}"
        )
        assert (
            props["purpose"] == "Families"
            and props["sourceCheckedOn"] == meta["checkedOn"]
        )
        assert item["type"] == "Feature" and item["geometry"]["type"] == "Point"
        lng, lat = item["geometry"]["coordinates"]
        assert WEST <= lng <= EAST and SOUTH <= lat <= NORTH
        assert (
            isinstance(props["publishedCapacity"], int)
            and props["publishedCapacity"] > 0
        )
        safe = {field: props[field] for field in PUBLIC_FIELDS}
        result[code] = dict(safe, point=(lng, lat))
        reference[code] = {
            "agency": props["agency"],
            "phone": props["agencyPhone"],
            "email": props["agencyEmail"],
            "controlRoom": props["controlRoomPhone"],
        }
    assert set(DESTINATIONS.values()) <= result.keys()
    return result, reference


SHELTERS, REFERENCE = load_directory(DATA / "delhi_family_shelters.geojson")


def destinations(state):
    return {
        key: state.get("destinations", {}).get(key, DESTINATIONS[key])
        for key in state["sites"]
    }


def pickup(family):
    name, default_point = PICKUPS[family["zone"]]
    point = family.get("pickup")
    return {
        "label": "Custom demo pickup" if point else name,
        "point": point or default_point,
    }


def geography(state):
    return {
        "destinations": destinations(state),
        "pickups": {family["id"]: pickup(family) for family in state["families"]},
        "zones": {key: name for key, (name, _) in PICKUPS.items()},
    }
