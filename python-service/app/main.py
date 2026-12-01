"""FastAPI entrypoint for the BloodConnect Real-Time Python Intelligence Service."""

from __future__ import annotations

from contextlib import asynccontextmanager
import logging
from typing import Any

from fastapi import Depends, FastAPI, Header, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from app.config import Settings, get_settings
from app.db import LiveDataStore
from app.models import InternalEventPayload, MatchRankRequest, SnapshotSyncPayload
from app.services.analytics import build_live_overview, rank_smart_matches
from app.services.realtime import ConnectionManager

logging.basicConfig(
    level=logging.INFO,
    format="[PythonIntel] %(asctime)s %(levelname)s %(message)s",
)


def create_app(custom_settings: Settings | None = None) -> FastAPI:
    settings = custom_settings or get_settings()
    store = LiveDataStore(settings)
    ws_manager = ConnectionManager()

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        await store.connect_mongo()
        yield
        await store.close()

    app = FastAPI(
        title="BloodConnect Python Real-Time Intelligence Service",
        version="1.0.0",
        description=(
            "FastAPI microservice providing real-time blood shortage detection, "
            "multi-factor donor/bank match scoring, and live WebSocket telemetry."
        ),
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.client_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.state.store = store
    app.state.ws_manager = ws_manager
    app.state.settings = settings

    def verify_internal_key(x_service_key: str | None = Header(default=None)) -> None:
        if settings.internal_service_key and x_service_key != settings.internal_service_key:
            raise HTTPException(status_code=401, detail="Invalid internal service key")

    @app.get("/health")
    async def health() -> dict[str, Any]:
        return {
            "status": "ok",
            "service": "BloodConnect Python FastAPI Intelligence",
            "mongoConnected": store.mongo_connected,
            "hasSyncedSnapshot": store.snapshot is not None,
            "snapshotUpdatedAt": store.snapshot_updated_at,
            "activeWebSocketClients": len(ws_manager.active_connections),
        }

    @app.get("/api/intel/live-overview")
    async def get_live_overview() -> dict[str, Any]:
        dataset = await store.load_dataset()
        return build_live_overview(dataset, list(store.recent_events))

    @app.get("/api/intel/demand-forecast")
    async def get_demand_forecast() -> dict[str, Any]:
        dataset = await store.load_dataset()
        overview = build_live_overview(dataset, list(store.recent_events))
        return {
            "generatedAt": overview["generatedAt"],
            "dataSource": overview["dataSource"],
            "bloodGroupMatrix": overview["bloodGroupMatrix"],
            "shortageAlerts": overview["shortageAlerts"],
            "cityDemand": overview["cityDemand"],
        }

    @app.post("/api/intel/match-rank")
    async def post_match_rank(payload: MatchRankRequest) -> dict[str, Any]:
        dataset = await store.load_dataset()
        return rank_smart_matches(dataset, payload)

    @app.post("/internal/sync-snapshot", dependencies=[Depends(verify_internal_key)])
    async def sync_snapshot(payload: SnapshotSyncPayload) -> dict[str, Any]:
        store.update_snapshot(payload.model_dump())
        dataset = await store.load_dataset()
        overview = build_live_overview(dataset, list(store.recent_events))
        await ws_manager.broadcast({"type": "intel:overview", "payload": overview})
        return {
            "status": "synced",
            "banks": len(payload.bloodBanks),
            "inventories": len(payload.inventories),
            "donors": len(payload.donors),
            "requests": len(payload.requests),
        }

    @app.post("/internal/events", dependencies=[Depends(verify_internal_key)])
    async def ingest_event(payload: InternalEventPayload) -> dict[str, Any]:
        if payload.snapshot is not None:
            store.update_snapshot(payload.snapshot)

        event_record = store.record_event(
            {
                "eventType": payload.eventType,
                "summary": payload.summary,
                "bloodGroup": payload.bloodGroup,
                "city": payload.city,
                "urgency": payload.urgency,
                "data": payload.data,
            }
        )
        dataset = await store.load_dataset()
        overview = build_live_overview(dataset, list(store.recent_events))
        await ws_manager.broadcast(
            {
                "type": "intel:event",
                "event": event_record,
                "payload": overview,
            }
        )
        return {"status": "broadcasted", "event": event_record}

    @app.websocket("/ws/live-intel")
    async def live_intel_websocket(websocket: WebSocket) -> None:
        await ws_manager.connect(websocket)
        try:
            dataset = await store.load_dataset()
            overview = build_live_overview(dataset, list(store.recent_events))
            await websocket.send_json({"type": "intel:overview", "payload": overview})

            while True:
                msg = await websocket.receive_text()
                if msg.strip().lower() == "refresh":
                    refreshed = await store.load_dataset()
                    latest_overview = build_live_overview(refreshed, list(store.recent_events))
                    await websocket.send_json({"type": "intel:overview", "payload": latest_overview})
        except WebSocketDisconnect:
            ws_manager.disconnect(websocket)
        except Exception:
            ws_manager.disconnect(websocket)

    return app


app = create_app()
