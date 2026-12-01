"""Configuration, blood compatibility constants, and geospatial helpers."""

from __future__ import annotations

import math
import os
from dataclasses import dataclass
from dotenv import load_dotenv

load_dotenv()

BLOOD_GROUPS: tuple[str, ...] = ("A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-")

BLOOD_COMPONENTS: tuple[str, ...] = (
    "Whole Blood",
    "Packed Red Blood Cells (PRBC)",
    "Fresh Frozen Plasma (FFP)",
    "Platelets (RDP/SDP)",
    "Cryoprecipitate",
)

ACTIVE_REQUEST_STATUSES: tuple[str, ...] = (
    "Pending",
    "Searching",
    "Donor Responded",
    "Blood Bank Confirmed",
    "Arranged",
)

# Standard ABO + Rh compatibility map (recipient -> compatible donor groups)
COMPATIBLE_DONOR_GROUPS: dict[str, tuple[str, ...]] = {
    "O-": ("O-",),
    "O+": ("O-", "O+"),
    "A-": ("O-", "A-"),
    "A+": ("O-", "O+", "A-", "A+"),
    "B-": ("O-", "B-"),
    "B+": ("O-", "O+", "B-", "B+"),
    "AB-": ("O-", "A-", "B-", "AB-"),
    "AB+": ("O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"),
}


@dataclass(frozen=True)
class Settings:
    port: int
    client_origins: list[str]
    node_api_url: str
    mongo_uri: str
    mongo_db_name: str
    internal_service_key: str


def get_settings() -> Settings:
    origins = [
        o.strip()
        for o in os.getenv("CLIENT_URL", "http://localhost:5173").split(",")
        if o.strip()
    ]
    return Settings(
        port=int(os.getenv("PORT", "8000")),
        client_origins=origins or ["http://localhost:5173"],
        node_api_url=os.getenv("NODE_API_URL", "http://localhost:5000").rstrip("/"),
        mongo_uri=os.getenv("MONGO_URI", "mongodb://127.0.0.1:27017/bloodconnect"),
        mongo_db_name=os.getenv("MONGO_DB_NAME", "bloodconnect"),
        internal_service_key=os.getenv("INTERNAL_SERVICE_KEY", ""),
    )


def haversine_distance_km(
    coords_a: list[float] | tuple[float, float] | None,
    coords_b: list[float] | tuple[float, float] | None,
) -> float | None:
    """Compute great-circle distance in km between two [lng, lat] coordinates."""
    if not coords_a or not coords_b or len(coords_a) != 2 or len(coords_b) != 2:
        return None
    lng1, lat1 = coords_a
    lng2, lat2 = coords_b
    if not all(isinstance(v, (int, float)) for v in (lng1, lat1, lng2, lat2)):
        return None

    r_km = 6371.0
    d_lat = math.radians(lat2 - lat1)
    d_lng = math.radians(lng2 - lng1)
    a = (
        math.sin(d_lat / 2) ** 2
        + math.cos(math.radians(lat1))
        * math.cos(math.radians(lat2))
        * math.sin(d_lng / 2) ** 2
    )
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return round(r_km * c, 1)


def approximate_coordinates(
    coords: list[float] | tuple[float, float] | None,
) -> list[float] | None:
    """Round coordinates to ~1.1 km precision so exact donor locations are never leaked."""
    if not coords or len(coords) != 2:
        return None
    lng, lat = coords
    if not isinstance(lng, (int, float)) or not isinstance(lat, (int, float)):
        return None
    return [round(float(lng), 2), round(float(lat), 2)]
