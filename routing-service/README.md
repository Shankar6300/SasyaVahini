# SasyaVahini — Routing & Fleet Optimization Microservice

FastAPI + Google OR-Tools CVRP (Capacitated Vehicle Routing Problem) engine.

## Prerequisites
- Python 3.12+ (or 3.10+)

## Quick Start

```bash
# 1. Create and activate virtual environment
python -m venv venv
# Windows:
.\venv\Scripts\activate
# Linux/Mac:
source venv/bin/activate

# 2. Install dependencies
pip install -r requirements.txt

# 3. Start server (Port 8001)
uvicorn main:app --host 0.0.0.0 --port 8001 --reload
```

## API Endpoints
- `GET /health` — Health check
- `POST /optimize` — Solves multi-stop CVRP with start depots, pickup nodes, demands, and buyer destination
- `POST /routes/quick-quote` and `GET /routes/quick-quote` — Return distance, ETA, toll estimate, route source, and resolved endpoint coordinates. Supply GPS coordinates or a 6-digit `originPincode` / `destPincode` or `originDistrict` / `destDistrict`. Missing locations and failed lookups return structured errors instead of a fabricated route.

Location fallback geocodes only the supplied pincode/district through OpenStreetMap Nominatim; configure `NOMINATIM_USER_AGENT` with an identifying application/contact value before production use. Resolved district/pincode coordinates are approximate area points. The quote reports GPS/geocoding source separately from the OSRM or estimated road-distance source.

*Note: If this microservice is not running, route planning can fall back to the Node 2-opt optimizer. GPS-based quick quotes fall back to Node OSRM and, if unavailable, an explicitly labeled Haversine estimate. Pincode/district-only quotes return a structured error if this service is unavailable; they never silently substitute coordinates.*
