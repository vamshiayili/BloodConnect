"""Database access layer supporting persistent MongoDB (Motor) and synced snapshots."""

from __future__ import annotations

from collections import deque
from datetime import datetime, timezone
import logging
from typing import Any
from urllib.parse import urlparse

from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase

from app.config import Settings

logger = logging.getLogger("bloodconnect.python.db")


class LiveDataStore:
    """Manages persistent MongoDB connection plus synchronized live snapshot & event feed."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.client: AsyncIOMotorClient | None = None
        self.db: AsyncIOMotorDatabase | None = None
        self.mongo_connected: bool = False
        self.last_mongo_error: str | None = None
        self.snapshot: dict[str, Any] | None = None
        self.snapshot_updated_at: str | None = None
        self.recent_events: deque[dict[str, Any]] = deque(maxlen=40)

    async def connect_mongo(self) -> bool:
        """Attempt non-fatal connection to the persistent MongoDB instance."""
        try:
            client = AsyncIOMotorClient(
                self.settings.mongo_uri,
                serverSelectionTimeoutMS=2500,
                connectTimeoutMS=2500,
            )
            await client.admin.command("ping")
            parsed = urlparse(self.settings.mongo_uri)
            uri_db = parsed.path.lstrip("/").split("?")[0]
            db_name = uri_db or self.settings.mongo_db_name
            self.client = client
            self.db = client[db_name]
            self.mongo_connected = True
            self.last_mongo_error = None
            logger.info("Connected Python service to MongoDB database '%s'", db_name)
            return True
        except Exception as exc:
            self.mongo_connected = False
            self.last_mongo_error = str(exc)
            logger.warning(
                "MongoDB not reachable at startup (%s). Running in synced-snapshot mode until MongoDB is available.",
                exc,
            )
            return False

    async def close(self) -> None:
        if self.client is not None:
            self.client.close()
            self.client = None
            self.db = None
            self.mongo_connected = False

    def update_snapshot(self, snapshot: dict[str, Any]) -> None:
        self.snapshot = snapshot
        self.snapshot_updated_at = datetime.now(timezone.utc).isoformat()

    def record_event(self, event: dict[str, Any]) -> dict[str, Any]:
        enriched = {
            "id": f"evt_{int(datetime.now(timezone.utc).timestamp() * 1000)}",
            "timestamp": datetime.now(timezone.utc).isoformat(),
            **event,
        }
        self.recent_events.appendleft(enriched)
        return enriched

    async def load_dataset(self) -> dict[str, Any]:
        """Load current operational collections from MongoDB or synchronized snapshot."""
        if self.mongo_connected and self.db is not None:
            try:
                blood_banks = await self.db["bloodbanks"].find(
                    {"verificationStatus": "approved"}
                ).to_list(length=200)
                inventories = await self.db["bloodinventories"].find({}).to_list(length=1000)
                donors = await self.db["donorprofiles"].find(
                    {
                        "isAvailable": True,
                        "willingnessAcknowledged": True,
                        "privacySettings.consentToLocationSearch": True,
                    }
                ).to_list(length=500)
                requests = await self.db["emergencyrequests"].find({}).sort(
                    "createdAt", -1
                ).to_list(length=300)
                hospitals_count = await self.db["hospitals"].count_documents(
                    {"verificationStatus": "approved"}
                )

                user_ids = [d.get("user") for d in donors if d.get("user")]
                users_by_id: dict[str, dict[str, Any]] = {}
                if user_ids:
                    users = await self.db["users"].find(
                        {"_id": {"$in": user_ids}},
                        {"name": 1, "isSuspended": 1},
                    ).to_list(length=500)
                    users_by_id = {str(u["_id"]): u for u in users}

                normalized_donors = []
                for donor in donors:
                    u = users_by_id.get(str(donor.get("user")), {})
                    if u.get("isSuspended"):
                        continue
                    normalized_donors.append(
                        {
                            **donor,
                            "displayName": (
                                f"{u['name'].split(' ')[0]} (Voluntary Donor)"
                                if u.get("name")
                                else "Voluntary Donor"
                            ),
                        }
                    )

                return {
                    "source": "mongodb",
                    "bloodBanks": [_stringify_ids(b) for b in blood_banks],
                    "inventories": [_stringify_ids(i) for i in inventories],
                    "donors": [_stringify_ids(d) for d in normalized_donors],
                    "requests": [_stringify_ids(r) for r in requests],
                    "hospitalsCount": hospitals_count,
                }
            except Exception as exc:
                logger.warning("MongoDB query failed, falling back to synced snapshot: %s", exc)
                self.mongo_connected = False
                self.last_mongo_error = str(exc)

        if self.snapshot is not None:
            return {
                "source": "synced-snapshot",
                "bloodBanks": self.snapshot.get("bloodBanks", []),
                "inventories": self.snapshot.get("inventories", []),
                "donors": self.snapshot.get("donors", []),
                "requests": self.snapshot.get("requests", []),
                "hospitalsCount": self.snapshot.get("hospitalsCount", 0),
            }

        return {
            "source": "empty",
            "bloodBanks": [],
            "inventories": [],
            "donors": [],
            "requests": [],
            "hospitalsCount": 0,
        }


def _stringify_ids(doc: dict[str, Any]) -> dict[str, Any]:
    """Convert BSON ObjectId/datetime values into JSON-safe primitives."""
    out: dict[str, Any] = {}
    for k, v in doc.items():
        if hasattr(v, "isoformat"):
            out[k] = v.isoformat()
        elif isinstance(v, list):
            out[k] = [_stringify_ids(item) if isinstance(item, dict) else _primitive(item) for item in v]
        elif isinstance(v, dict):
            out[k] = _stringify_ids(v)
        else:
            out[k] = _primitive(v)
    return out


def _primitive(val: Any) -> Any:
    if hasattr(val, "isoformat"):
        return val.isoformat()
    if type(val).__name__ == "ObjectId":
        return str(val)
    return val
