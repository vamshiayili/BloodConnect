"""Unit and integration tests for the BloodConnect Python FastAPI intelligence service."""

from __future__ import annotations

import asyncio
import pytest
from fastapi import HTTPException

from app.config import Settings, approximate_coordinates, haversine_distance_km
from app.main import create_app
from app.models import InternalEventPayload, MatchRankRequest, SnapshotSyncPayload
from app.services.analytics import compute_blood_group_pressure, rank_smart_matches


def _sample_snapshot() -> dict:
    return {
        "bloodBanks": [
            {
                "_id": "bank-1",
                "name": "Deccan Regional Blood Center",
                "city": "Hyderabad",
                "phone": "040-23001001",
                "is24Hours": True,
                "operatingHours": "24x7 Emergency Service",
                "location": {"type": "Point", "coordinates": [78.4482, 17.4156]},
            },
            {
                "_id": "bank-2",
                "name": "Secunderabad Lifeline Blood Bank",
                "city": "Hyderabad",
                "phone": "040-27002002",
                "is24Hours": False,
                "operatingHours": "08:00 - 22:00",
                "location": {"type": "Point", "coordinates": [78.5012, 17.4399]},
            },
        ],
        "inventories": [
            {
                "bloodBank": "bank-1",
                "bloodGroup": "O+",
                "component": "Packed Red Blood Cells (PRBC)",
                "unitsAvailable": 14,
            },
            {
                "bloodBank": "bank-1",
                "bloodGroup": "O-",
                "component": "Packed Red Blood Cells (PRBC)",
                "unitsAvailable": 2,
            },
            {
                "bloodBank": "bank-2",
                "bloodGroup": "AB+",
                "component": "Packed Red Blood Cells (PRBC)",
                "unitsAvailable": 10,
            },
        ],
        "donors": [
            {
                "_id": "donor-1",
                "displayName": "Swami (Voluntary Donor)",
                "bloodGroup": "O+",
                "isAvailable": True,
                "city": "Hyderabad",
                "addressArea": "Banjara Hills",
                "location": {"type": "Point", "coordinates": [78.4482, 17.4156]},
                "serviceRadiusKm": 25,
                "totalDonationsLogged": 4,
                "privacySettings": {"showApproximateLocation": True},
            },
            {
                "_id": "donor-2",
                "displayName": "Karthik (Voluntary Donor)",
                "bloodGroup": "O-",
                "isAvailable": True,
                "city": "Hyderabad",
                "addressArea": "Madhapur",
                "location": {"type": "Point", "coordinates": [78.3915, 17.4486]},
                "serviceRadiusKm": 30,
                "totalDonationsLogged": 2,
                "privacySettings": {"showApproximateLocation": False},
            },
        ],
        "requests": [
            {
                "_id": "req-1",
                "bloodGroup": "O-",
                "unitsRequired": 4,
                "urgency": "critical",
                "city": "Hyderabad",
                "status": "Searching",
            },
            {
                "_id": "req-2",
                "bloodGroup": "O+",
                "unitsRequired": 2,
                "urgency": "moderate",
                "city": "Hyderabad",
                "status": "Completed",
            },
        ],
        "hospitalsCount": 1,
    }


def test_geo_helpers_and_privacy_rounding() -> None:
    dist = haversine_distance_km([78.4482, 17.4156], [78.5012, 17.4399])
    assert dist is not None and 5.0 < dist < 8.0

    approx = approximate_coordinates([78.448291, 17.415688])
    assert approx == [78.45, 17.42]


def test_blood_group_pressure_detects_critical_shortage() -> None:
    matrix, alerts = compute_blood_group_pressure(_sample_snapshot())
    o_neg = next(item for item in matrix if item["bloodGroup"] == "O-")
    assert o_neg["unitsAvailable"] == 2
    assert o_neg["unitsRequested"] == 4
    assert o_neg["severity"] == "critical"
    assert any(a["bloodGroup"] == "O-" and a["severity"] == "critical" for a in alerts)


def test_smart_match_ranking_and_donor_privacy() -> None:
    query = MatchRankRequest(
        bloodGroup="O+",
        component="Packed Red Blood Cells (PRBC)",
        unitsRequired=2,
        urgency="high",
        lat=17.4156,
        lng=78.4482,
        maxRadiusKm=50,
    )
    ranked = rank_smart_matches(_sample_snapshot(), query)
    assert len(ranked["rankedBloodBanks"]) >= 1
    assert ranked["rankedBloodBanks"][0]["bloodBankId"] == "bank-1"
    assert ranked["rankedBloodBanks"][0]["exactUnitsAvailable"] == 14

    donors = ranked["rankedDonors"]
    assert len(donors) == 2
    assert donors[0]["bloodGroup"] == "O+"
    assert donors[0]["isExactMatch"] is True
    assert donors[0]["approximateCoordinates"] == [78.45, 17.42]
    assert donors[1]["approximateCoordinates"] is None
    assert donors[1]["addressArea"] == "Area hidden by privacy preference"


def test_fastapi_endpoints_and_websocket_stream() -> None:
    settings = Settings(
        port=8000,
        client_origins=["http://localhost:5173"],
        node_api_url="http://localhost:5000",
        mongo_uri="mongodb://127.0.0.1:27999/unused",
        mongo_db_name="bloodconnect",
        internal_service_key="test_secret_key",
    )
    app = create_app(settings)
    routes = {route.path: route.endpoint for route in app.routes if hasattr(route, "endpoint")}

    class _FakeWebSocket:
        def __init__(self) -> None:
            self.accepted = False
            self.sent: list[dict] = []

        async def accept(self) -> None:
            self.accepted = True

        async def send_json(self, data: dict) -> None:
            self.sent.append(data)

    async def _run() -> None:
        fake_ws = _FakeWebSocket()
        await app.state.ws_manager.connect(fake_ws)
        assert fake_ws.accepted is True

        health_data = await routes["/health"]()
        assert health_data["status"] == "ok"
        assert health_data["activeWebSocketClients"] == 1

        # Verify internal service key dependency rejects unauthorized requests
        verify_dep = next(
            dep.call
            for route in app.routes
            if getattr(route, "path", None) == "/internal/sync-snapshot"
            for dep in route.dependant.dependencies
        )
        with pytest.raises(HTTPException) as exc_info:
            verify_dep(x_service_key="wrong_key")
        assert exc_info.value.status_code == 401
        verify_dep(x_service_key="test_secret_key")

        sync_res = await routes["/internal/sync-snapshot"](SnapshotSyncPayload(**_sample_snapshot()))
        assert sync_res["banks"] == 2

        overview = await routes["/api/intel/live-overview"]()
        assert overview["summary"]["verifiedBloodBanks"] == 2
        assert overview["summary"]["availableDonors"] == 2
        assert overview["summary"]["criticalAlertsCount"] >= 1

        match_res = await routes["/api/intel/match-rank"](
            MatchRankRequest(
                bloodGroup="O+",
                component="Packed Red Blood Cells (PRBC)",
                unitsRequired=2,
            )
        )
        assert match_res["rankedBloodBanks"][0]["bloodBankId"] == "bank-1"

        evt_res = await routes["/internal/events"](
            InternalEventPayload(
                eventType="request:created",
                summary="Urgent O- request at Care Hospital, Hyderabad",
                bloodGroup="O-",
                city="Hyderabad",
                urgency="critical",
            )
        )
        assert evt_res["status"] == "broadcasted"

        assert any(msg.get("type") == "intel:overview" for msg in fake_ws.sent)
        evt_msgs = [msg for msg in fake_ws.sent if msg.get("type") == "intel:event"]
        assert len(evt_msgs) == 1
        assert evt_msgs[0]["event"]["eventType"] == "request:created"
        app.state.ws_manager.disconnect(fake_ws)

    asyncio.run(_run())
