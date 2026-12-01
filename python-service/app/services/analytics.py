"""Real-time blood shortage intelligence, demand forecasting, and smart match scoring."""

from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timezone
from typing import Any

from app.config import (
    ACTIVE_REQUEST_STATUSES,
    BLOOD_GROUPS,
    COMPATIBLE_DONOR_GROUPS,
    approximate_coordinates,
    haversine_distance_km,
)
from app.models import MatchRankRequest


def _parse_dt(value: Any) -> datetime | None:
    if not value:
        return None
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    if isinstance(value, str):
        try:
            normalized = value.replace("Z", "+00:00")
            parsed = datetime.fromisoformat(normalized)
            return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)
        except ValueError:
            return None
    return None


def _hours_since(value: Any) -> float | None:
    dt = _parse_dt(value)
    if not dt:
        return None
    delta = datetime.now(timezone.utc) - dt
    return round(max(0.0, delta.total_seconds() / 3600.0), 1)


def compute_blood_group_pressure(dataset: dict[str, Any]) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Compute real-time supply vs. active demand and shortage alerts per blood group."""
    inventories = dataset.get("inventories", [])
    requests = dataset.get("requests", [])
    donors = dataset.get("donors", [])

    stock_by_group: dict[str, int] = defaultdict(int)
    bank_ids_by_group: dict[str, set[str]] = defaultdict(set)
    for item in inventories:
        bg = item.get("bloodGroup")
        if bg in BLOOD_GROUPS:
            units = max(0, int(item.get("unitsAvailable") or 0))
            stock_by_group[bg] += units
            if units > 0 and item.get("bloodBank"):
                bank_ids_by_group[bg].add(str(item["bloodBank"]))

    active_req_count_by_group: dict[str, int] = defaultdict(int)
    active_units_by_group: dict[str, int] = defaultdict(int)
    critical_reqs_by_group: dict[str, int] = defaultdict(int)
    for req in requests:
        bg = req.get("bloodGroup")
        if bg not in BLOOD_GROUPS:
            continue
        if req.get("status") in ACTIVE_REQUEST_STATUSES:
            active_req_count_by_group[bg] += 1
            active_units_by_group[bg] += max(1, int(req.get("unitsRequired") or 1))
            if req.get("urgency") == "critical":
                critical_reqs_by_group[bg] += 1

    donors_by_group: dict[str, int] = defaultdict(int)
    for donor in donors:
        bg = donor.get("bloodGroup")
        if bg in BLOOD_GROUPS and donor.get("isAvailable", True):
            donors_by_group[bg] += 1

    matrix: list[dict[str, Any]] = []
    alerts: list[dict[str, Any]] = []

    for bg in BLOOD_GROUPS:
        units_available = stock_by_group[bg]
        units_requested = active_units_by_group[bg]
        active_requests = active_req_count_by_group[bg]
        available_donors = donors_by_group[bg]
        critical_count = critical_reqs_by_group[bg]

        if units_requested > 0:
            coverage_ratio = round(units_available / units_requested, 2)
        else:
            coverage_ratio = 1.0 if units_available > 0 else 0.5

        if (units_requested > units_available) or (units_available == 0 and active_requests > 0) or critical_count > 0:
            severity = "critical"
        elif units_available <= 4 or (units_requested > 0 and coverage_ratio < 1.5):
            severity = "warning"
        else:
            severity = "healthy"

        entry = {
            "bloodGroup": bg,
            "unitsAvailable": units_available,
            "banksWithStock": len(bank_ids_by_group[bg]),
            "activeRequests": active_requests,
            "unitsRequested": units_requested,
            "criticalRequests": critical_count,
            "availableDonors": available_donors,
            "coverageRatio": coverage_ratio,
            "severity": severity,
        }
        matrix.append(entry)

        if severity in ("critical", "warning"):
            reason = (
                f"Active demand ({units_requested} units) exceeds verified stock ({units_available} units)"
                if units_requested > units_available
                else f"Low verified stock ({units_available} units available across {len(bank_ids_by_group[bg])} bank(s))"
            )
            alerts.append(
                {
                    "bloodGroup": bg,
                    "severity": severity,
                    "unitsAvailable": units_available,
                    "unitsRequested": units_requested,
                    "availableDonors": available_donors,
                    "message": reason,
                }
            )

    alerts.sort(key=lambda a: (0 if a["severity"] == "critical" else 1, -a["unitsRequested"], a["unitsAvailable"]))
    return matrix, alerts


def compute_city_demand(dataset: dict[str, Any]) -> list[dict[str, Any]]:
    """Aggregate live active/completed emergency demand and bank coverage by city."""
    banks = dataset.get("bloodBanks", [])
    requests = dataset.get("requests", [])
    donors = dataset.get("donors", [])

    cities: dict[str, dict[str, Any]] = defaultdict(
        lambda: {"city": "", "verifiedBanks": 0, "availableDonors": 0, "activeRequests": 0, "completedRequests": 0}
    )

    for b in banks:
        city = (b.get("city") or "Unknown").strip()
        key = city.lower()
        cities[key]["city"] = cities[key]["city"] or city
        cities[key]["verifiedBanks"] += 1

    for d in donors:
        city = (d.get("city") or "Unknown").strip()
        key = city.lower()
        cities[key]["city"] = cities[key]["city"] or city
        cities[key]["availableDonors"] += 1

    for r in requests:
        city = (r.get("city") or "Unknown").strip()
        key = city.lower()
        cities[key]["city"] = cities[key]["city"] or city
        if r.get("status") in ACTIVE_REQUEST_STATUSES:
            cities[key]["activeRequests"] += 1
        elif r.get("status") == "Completed":
            cities[key]["completedRequests"] += 1

    result = list(cities.values())
    result.sort(key=lambda c: (-c["activeRequests"], -c["verifiedBanks"], c["city"]))
    return result


def build_live_overview(
    dataset: dict[str, Any],
    recent_events: list[dict[str, Any]],
) -> dict[str, Any]:
    """Assemble the complete real-time Python intelligence snapshot for dashboards & WebSockets."""
    matrix, alerts = compute_blood_group_pressure(dataset)
    city_demand = compute_city_demand(dataset)
    requests = dataset.get("requests", [])
    inventories = dataset.get("inventories", [])

    active_requests = [r for r in requests if r.get("status") in ACTIVE_REQUEST_STATUSES]
    completed_requests = [r for r in requests if r.get("status") == "Completed"]
    total_units_stocked = sum(max(0, int(i.get("unitsAvailable") or 0)) for i in inventories)

    return {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "dataSource": dataset.get("source", "empty"),
        "summary": {
            "verifiedBloodBanks": len(dataset.get("bloodBanks", [])),
            "verifiedHospitals": int(dataset.get("hospitalsCount") or 0),
            "availableDonors": len(dataset.get("donors", [])),
            "totalUnitsInStock": total_units_stocked,
            "activeRequests": len(active_requests),
            "completedRequests": len(completed_requests),
            "criticalAlertsCount": sum(1 for a in alerts if a["severity"] == "critical"),
            "warningAlertsCount": sum(1 for a in alerts if a["severity"] == "warning"),
        },
        "bloodGroupMatrix": matrix,
        "shortageAlerts": alerts,
        "cityDemand": city_demand,
        "recentEvents": recent_events[:20],
        "medicalSafetyNotice": (
            "Python real-time scoring and shortage analytics are informational coordination aids only. "
            "Medical eligibility, compatibility cross-matching, and transfusion remain strictly under licensed blood banks."
        ),
    }


def rank_smart_matches(dataset: dict[str, Any], query: MatchRankRequest) -> dict[str, Any]:
    """Rank verified blood banks and consenting voluntary donors for an emergency need."""
    target_coords = (
        [query.lng, query.lat]
        if query.lng is not None and query.lat is not None
        else None
    )
    compatible_groups = COMPATIBLE_DONOR_GROUPS.get(query.bloodGroup, (query.bloodGroup,))

    # Index inventory by bloodBankId
    inv_by_bank: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for item in dataset.get("inventories", []):
        if item.get("bloodBank"):
            inv_by_bank[str(item["bloodBank"])].append(item)

    ranked_banks: list[dict[str, Any]] = []
    for bank in dataset.get("bloodBanks", []):
        bank_id = str(bank.get("_id", ""))
        if not bank_id:
            continue

        if query.city and query.city.strip().lower() not in (bank.get("city") or "").lower():
            # Allow distance-based inclusion even if city differs when coordinates exist
            pass

        coords = (bank.get("location") or {}).get("coordinates")
        dist_km = haversine_distance_km(target_coords, coords)
        if dist_km is not None and dist_km > query.maxRadiusKm:
            continue

        bank_items = inv_by_bank.get(bank_id, [])
        exact_units = 0
        compatible_units = 0
        latest_update = bank.get("lastInventoryUpdatedAt")

        for item in bank_items:
            units = max(0, int(item.get("unitsAvailable") or 0))
            if units <= 0:
                continue
            item_updated = item.get("lastUpdatedAt")
            if item_updated and (not latest_update or str(item_updated) > str(latest_update)):
                latest_update = item_updated
            if item.get("component") == query.component:
                if item.get("bloodGroup") == query.bloodGroup:
                    exact_units += units
                elif item.get("bloodGroup") in compatible_groups:
                    compatible_units += units

        if exact_units == 0 and compatible_units == 0:
            # Keep nearby 24x7 banks with lower score if within radius, or skip if zero stock and far
            if dist_km is not None and dist_km > 25:
                continue

        # Multi-factor weighted score (0 - 100)
        if exact_units >= query.unitsRequired:
            stock_score = 45.0
        elif exact_units > 0:
            stock_score = 32.0 * (exact_units / query.unitsRequired)
        elif compatible_units >= query.unitsRequired:
            stock_score = 26.0
        elif compatible_units > 0:
            stock_score = 18.0
        else:
            stock_score = 4.0

        dist_score = (
            max(0.0, 30.0 * (1.0 - (dist_km / query.maxRadiusKm)))
            if dist_km is not None
            else 15.0
        )

        hours_old = _hours_since(latest_update)
        if hours_old is None:
            freshness_score = 5.0
        elif hours_old <= 6:
            freshness_score = 15.0
        elif hours_old <= 24:
            freshness_score = 10.0
        else:
            freshness_score = 4.0

        service_score = 10.0 if bank.get("is24Hours", True) else 4.0
        total_score = round(min(100.0, stock_score + dist_score + freshness_score + service_score), 1)

        ranked_banks.append(
            {
                "bloodBankId": bank_id,
                "name": bank.get("name", "Verified Blood Bank"),
                "city": bank.get("city", ""),
                "phone": bank.get("phone", ""),
                "operatingHours": bank.get("operatingHours", "24x7 Emergency Service"),
                "exactUnitsAvailable": exact_units,
                "compatibleUnitsAvailable": compatible_units,
                "distanceKm": dist_km,
                "inventoryHoursOld": hours_old,
                "matchScore": total_score,
                "matchTier": (
                    "Optimal Match"
                    if total_score >= 75
                    else "Strong Match"
                    if total_score >= 50
                    else "Backup Option"
                ),
            }
        )

    ranked_banks.sort(key=lambda b: (-b["matchScore"], b["distanceKm"] if b["distanceKm"] is not None else 9999))

    ranked_donors: list[dict[str, Any]] = []
    for donor in dataset.get("donors", []):
        if not donor.get("isAvailable", True):
            continue
        donor_bg = donor.get("bloodGroup")
        if donor_bg not in compatible_groups:
            continue

        coords = (donor.get("location") or {}).get("coordinates")
        dist_km = haversine_distance_km(target_coords, coords)
        service_radius = float(donor.get("serviceRadiusKm") or 25)
        effective_limit = min(query.maxRadiusKm, service_radius)
        if dist_km is not None and dist_km > effective_limit:
            continue

        exact_bonus = 45.0 if donor_bg == query.bloodGroup else 28.0
        dist_score = (
            max(0.0, 35.0 * (1.0 - (dist_km / max(effective_limit, 1.0))))
            if dist_km is not None
            else 18.0
        )
        donations_logged = int(donor.get("totalDonationsLogged") or 0)
        experience_score = min(20.0, donations_logged * 4.0)
        total_score = round(min(100.0, exact_bonus + dist_score + experience_score), 1)

        show_approx = (donor.get("privacySettings") or {}).get("showApproximateLocation", True)
        ranked_donors.append(
            {
                "donorProfileId": str(donor.get("_id", "")),
                "displayName": donor.get("displayName", "Voluntary Donor"),
                "bloodGroup": donor_bg,
                "isExactMatch": donor_bg == query.bloodGroup,
                "city": donor.get("city", ""),
                "addressArea": donor.get("addressArea", "") if show_approx else "Area hidden by privacy preference",
                "approximateCoordinates": approximate_coordinates(coords) if show_approx else None,
                "distanceKm": dist_km,
                "totalDonationsLogged": donations_logged,
                "matchScore": total_score,
                "contactProtected": True,
            }
        )

    ranked_donors.sort(key=lambda d: (-d["matchScore"], d["distanceKm"] if d["distanceKm"] is not None else 9999))

    return {
        "query": {
            "bloodGroup": query.bloodGroup,
            "component": query.component,
            "unitsRequired": query.unitsRequired,
            "urgency": query.urgency,
            "compatibleGroupsConsidered": list(compatible_groups),
        },
        "rankedBloodBanks": ranked_banks[:10],
        "rankedDonors": ranked_donors[:10],
        "medicalEligibilityNotice": (
            "Matching scores prioritize proximity and reported availability only. "
            "Final blood compatibility and donor eligibility must always be verified via cross-matching by licensed medical staff."
        ),
    }
