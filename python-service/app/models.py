"""Pydantic schemas for REST endpoints, internal sync, and real-time events."""

from __future__ import annotations

from typing import Any, Literal
from pydantic import BaseModel, Field

from app.config import BLOOD_COMPONENTS, BLOOD_GROUPS


class MatchRankRequest(BaseModel):
    bloodGroup: Literal["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] = "O+"
    component: str = Field(default="Packed Red Blood Cells (PRBC)")
    unitsRequired: int = Field(default=1, ge=1, le=20)
    urgency: Literal["critical", "high", "moderate"] = "high"
    city: str | None = None
    lat: float | None = Field(default=17.385, ge=-90, le=90)
    lng: float | None = Field(default=78.4867, ge=-180, le=180)
    maxRadiusKm: float = Field(default=50.0, ge=1, le=250)


class InternalEventPayload(BaseModel):
    eventType: str = Field(..., min_length=2, max_length=80)
    summary: str = Field(default="", max_length=300)
    bloodGroup: str | None = None
    city: str | None = None
    urgency: str | None = None
    data: dict[str, Any] = Field(default_factory=dict)
    snapshot: dict[str, Any] | None = None


class SnapshotSyncPayload(BaseModel):
    bloodBanks: list[dict[str, Any]] = Field(default_factory=list)
    inventories: list[dict[str, Any]] = Field(default_factory=list)
    donors: list[dict[str, Any]] = Field(default_factory=list)
    requests: list[dict[str, Any]] = Field(default_factory=list)
    hospitalsCount: int = 0


def validate_component(component: str) -> str:
    return component if component in BLOOD_COMPONENTS else BLOOD_COMPONENTS[1]


def validate_blood_group(blood_group: str) -> str:
    return blood_group if blood_group in BLOOD_GROUPS else "O+"
