import hashlib
import json
import re
import os
import subprocess
import time
from datetime import datetime, timezone, timedelta
from typing import Any

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

load_dotenv()

STELLAR_NETWORK = os.getenv("STELLAR_NETWORK", "testnet")
STELLAR_RPC_URL = os.getenv("STELLAR_RPC_URL", "https://soroban-testnet.stellar.org")
STELLAR_NETWORK_PASSPHRASE = os.getenv(
    "STELLAR_NETWORK_PASSPHRASE", "Test SDF Network ; September 2015"
)
DRYTRIGGER_CONTRACT_ID = os.getenv("DRYTRIGGER_CONTRACT_ID", "")
ORACLE_SECRET_KEY = os.getenv("ORACLE_SECRET_KEY", "")
ORACLE_IDENTITY = os.getenv("ORACLE_IDENTITY", "")
ORACLE_ADDRESS = os.getenv("ORACLE_ADDRESS", "")
OPEN_METEO_BASE_URL = os.getenv(
    "OPEN_METEO_BASE_URL", "https://api.open-meteo.com/v1/forecast"
)
NASA_POWER_BASE_URL = os.getenv(
    "NASA_POWER_BASE_URL",
    "https://power.larc.nasa.gov/api/temporal/daily/point",
)
REQUEST_TIMEOUT_SECONDS = float(os.getenv("REQUEST_TIMEOUT_SECONDS", "15"))

app = FastAPI(title="DryTrigger Oracle Worker", version="0.1.0")
allowed_origins = [
    o.strip()
    for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",")
    if o.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_origin_regex=os.getenv("ALLOWED_ORIGIN_REGEX", r"https://.*\.vercel\.app"),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class WeatherRequest(BaseModel):
    lat: float = Field(..., ge=-90, le=90)
    lon: float = Field(..., ge=-180, le=180)
    date_utc: str | None = Field(
        default=None,
        description="UTC date YYYY-MM-DD. Defaults to today (UTC).",
    )


class WeatherReading(BaseModel):
    lat: float
    lon: float
    date_utc: str
    source_a_name: str
    source_a_mm: int
    source_b_name: str
    source_b_mm: int
    settled_mm: int
    observed_at_ms: int
    payload: dict[str, Any]
    payload_hash_hex: str


class SettleRequest(BaseModel):
    policy_id: int = Field(..., ge=0)
    lat: float = Field(..., ge=-90, le=90)
    lon: float = Field(..., ge=-180, le=180)
    date_utc: str | None = None
    demo_mode: bool = False
    demo_source_a_mm: int | None = Field(default=None, ge=0)
    demo_source_b_mm: int | None = Field(default=None, ge=0)


class SettleResponse(BaseModel):
    reading: WeatherReading
    tx_hash: str | None
    cli_output: str | None
    dry_run: bool = False


def utc_today() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def now_ms() -> int:
    return int(time.time() * 1000)


def canonical_json(data: dict[str, Any]) -> str:
    return json.dumps(data, separators=(",", ":"), sort_keys=True, ensure_ascii=True)


def sha256_hex(data: dict[str, Any]) -> str:
    return hashlib.sha256(canonical_json(data).encode("utf-8")).hexdigest()


def build_payload(
    *,
    policy_id: int,
    lat: float,
    lon: float,
    date_utc: str,
    source_a_name: str,
    source_a_mm: int,
    source_b_name: str,
    source_b_mm: int,
    observed_at_ms: int,
    demo_mode: bool,
) -> dict[str, Any]:
    return {
        "contract_id": DRYTRIGGER_CONTRACT_ID,
        "date_utc": date_utc,
        "demo_mode": demo_mode,
        "lat": round(lat, 6),
        "lon": round(lon, 6),
        "network": STELLAR_NETWORK,
        "observed_at_ms": observed_at_ms,
        "policy_id": policy_id,
        "source_a_mm": source_a_mm,
        "source_a_name": source_a_name,
        "source_b_mm": source_b_mm,
        "source_b_name": source_b_name,
        "version": "drytrigger-v1",
    }


async def fetch_open_meteo_mm(client: httpx.AsyncClient, lat: float, lon: float, date_utc: str) -> int:
    params = {
        "latitude": lat,
        "longitude": lon,
        "daily": "precipitation_sum",
        "timezone": "UTC",
        "start_date": date_utc,
        "end_date": date_utc,
    }
    resp = await client.get(OPEN_METEO_BASE_URL, params=params)
    resp.raise_for_status()
    data = resp.json()
    daily = data.get("daily", {})
    values = daily.get("precipitation_sum", [])
    if not values or values[0] is None:
        raise HTTPException(status_code=502, detail="Open-Meteo returned no precipitation data")
    mm = float(values[0])
    if mm < 0:
        raise HTTPException(status_code=502, detail="Open-Meteo returned invalid precipitation value")
    return int(round(mm))


async def fetch_nasa_power_mm(client: httpx.AsyncClient, lat: float, lon: float, date_utc: str) -> int:
    # NASA POWER daily data can lag by 1-2 days; fall back to previous day if missing.
    candidates = [date_utc]
    try:
        dt = datetime.strptime(date_utc, "%Y-%m-%d")
        for i in range(1, 8):
            candidates.append((dt - timedelta(days=i)).strftime("%Y-%m-%d"))
    except ValueError:
        pass

    last_error = "NASA POWER returned no precipitation data"
    for candidate in candidates:
        date_compact = candidate.replace("-", "")
        params = {
            "parameters": "PRECTOTCORR",
            "community": "AG",
            "longitude": lon,
            "latitude": lat,
            "start": date_compact,
            "end": date_compact,
            "format": "JSON",
        }
        resp = await client.get(NASA_POWER_BASE_URL, params=params)
        resp.raise_for_status()
        data = resp.json()
        try:
            value = data["properties"]["parameter"]["PRECTOTCORR"][date_compact]
        except Exception:
            last_error = "NASA POWER returned no precipitation data"
            continue
        mm = float(value)
        # NASA POWER uses -999 for missing values in some cases
        if mm < 0:
            last_error = "NASA POWER returned missing precipitation value"
            continue
        return int(round(mm))

    raise HTTPException(status_code=502, detail=last_error)


async def collect_weather(
    lat: float,
    lon: float,
    date_utc: str,
    *,
    demo_mode: bool = False,
    demo_source_a_mm: int | None = None,
    demo_source_b_mm: int | None = None,
    policy_id: int = 0,
) -> WeatherReading:
    observed_at = now_ms()
    if demo_mode:
        if demo_source_a_mm is None or demo_source_b_mm is None:
            raise HTTPException(
                status_code=400,
                detail="demo_mode requires demo_source_a_mm and demo_source_b_mm",
            )
        source_a_name = "demo_open_meteo"
        source_b_name = "demo_nasa_power"
        source_a_mm = demo_source_a_mm
        source_b_mm = demo_source_b_mm
    else:
        async with httpx.AsyncClient(timeout=REQUEST_TIMEOUT_SECONDS) as client:
            source_a_mm = await fetch_open_meteo_mm(client, lat, lon, date_utc)
            source_b_mm = await fetch_nasa_power_mm(client, lat, lon, date_utc)
        source_a_name = "open_meteo"
        source_b_name = "nasa_power"

    payload = build_payload(
        policy_id=policy_id,
        lat=lat,
        lon=lon,
        date_utc=date_utc,
        source_a_name=source_a_name,
        source_a_mm=source_a_mm,
        source_b_name=source_b_name,
        source_b_mm=source_b_mm,
        observed_at_ms=observed_at,
        demo_mode=demo_mode,
    )
    return WeatherReading(
        lat=lat,
        lon=lon,
        date_utc=date_utc,
        source_a_name=source_a_name,
        source_a_mm=source_a_mm,
        source_b_name=source_b_name,
        source_b_mm=source_b_mm,
        settled_mm=(source_a_mm + source_b_mm) // 2,
        observed_at_ms=observed_at,
        payload=payload,
        payload_hash_hex=sha256_hex(payload),
    )


def resolve_oracle_address() -> str:
    if ORACLE_ADDRESS:
        return ORACLE_ADDRESS
    if ORACLE_IDENTITY:
        result = subprocess.run(
            ["stellar", "keys", "address", ORACLE_IDENTITY],
            capture_output=True,
            text=True,
            check=False,
        )
        if result.returncode == 0:
            address = result.stdout.strip().splitlines()[-1].strip()
            if address.startswith("G") and len(address) == 56:
                return address
        raise HTTPException(status_code=500, detail="Could not resolve ORACLE_ADDRESS from ORACLE_IDENTITY")
    raise HTTPException(
        status_code=500,
        detail="Configure ORACLE_ADDRESS (public) or ORACLE_IDENTITY",
    )


CONTRACT_ERROR_NAMES = {
    1: "AlreadyInitialized (contract was already initialized)",
    2: "NotInitialized (contract is not initialized)",
    3: "Unauthorized (only the authorized oracle can submit reports)",
    4: "PolicyNotFound (policy ID does not exist)",
    5: "PolicyInactive (policy is already settled or inactive)",
    6: "PolicyExpired (policy duration has ended)",
    7: "StaleReport (weather report is older than the allowed max age)",
    8: "DivergenceTooHigh (weather sources differ more than the allowed gap)",
    9: "AmountInvalid (amount must be greater than zero)",
    10: "LocationInvalid (latitude/longitude is invalid)",
}


def explain_contract_error(output: str) -> str | None:
    m = re.search(r"Error\(Contract, #(?P<code>\d+)\)", output)
    if not m:
        return None
    code = int(m.group("code"))
    name = CONTRACT_ERROR_NAMES.get(code)
    if name:
        return f"Contract error #{code}: {name}"
    return f"Contract error #{code}: Unknown contract error"


def run_stellar_report_and_settle(reading: WeatherReading, policy_id: int) -> tuple[str | None, str]:
    if not DRYTRIGGER_CONTRACT_ID:
        raise HTTPException(status_code=500, detail="DRYTRIGGER_CONTRACT_ID is not configured")

    source_account = ORACLE_SECRET_KEY or ORACLE_IDENTITY
    if not source_account:
        raise HTTPException(
            status_code=500,
            detail="Configure ORACLE_SECRET_KEY or ORACLE_IDENTITY for signed transactions",
        )

    oracle_address = resolve_oracle_address()

    cmd = [
        "stellar",
        "contract",
        "invoke",
        "--id",
        DRYTRIGGER_CONTRACT_ID,
        "--source-account",
        source_account,
        "--rpc-url",
        STELLAR_RPC_URL,
        "--network-passphrase",
        STELLAR_NETWORK_PASSPHRASE,
        "--",
        "report_and_settle",
        "--oracle",
        oracle_address,
        "--policy_id",
        str(policy_id),
        "--source_a_mm",
        str(reading.source_a_mm),
        "--source_b_mm",
        str(reading.source_b_mm),
        "--payload_hash",
        reading.payload_hash_hex,
        "--observed_at_ms",
        str(reading.observed_at_ms),
    ]

    # When a secret key is passed, avoid logging it; we only return tx hash/output summary.
    result = subprocess.run(cmd, capture_output=True, text=True, check=False)
    output = (result.stdout or "") + ("\n" + result.stderr if result.stderr else "")
    output = output.strip()

    if result.returncode != 0:
        # Redact secret key if present
        if ORACLE_SECRET_KEY:
            output = output.replace(ORACLE_SECRET_KEY, "[REDACTED]")
        friendly = explain_contract_error(output)
        detail = f"stellar contract invoke failed: {friendly}. {output[-2000:]}" if friendly else f"stellar contract invoke failed: {output[-2000:]}"
        raise HTTPException(status_code=502, detail=detail)

    tx_hash = None
    for line in output.splitlines():
        line = line.strip()
        # stellar CLI prints tx hash lines in different formats; capture 64-char hex
        if len(line) == 64 and all(c in "0123456789abcdef" for c in line.lower()):
            tx_hash = line.lower()
        if "explorer/testnet/tx/" in line:
            tx_hash = line.rstrip("/").split("/")[-1]
    if ORACLE_SECRET_KEY:
        output = output.replace(ORACLE_SECRET_KEY, "[REDACTED]")
    return tx_hash, output[-4000:]


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/weather", response_model=WeatherReading)
async def weather(req: WeatherRequest) -> WeatherReading:
    date_utc = req.date_utc or utc_today()
    return await collect_weather(req.lat, req.lon, date_utc, policy_id=0)


@app.post("/settle", response_model=SettleResponse)
async def settle(req: SettleRequest) -> SettleResponse:
    date_utc = req.date_utc or utc_today()
    reading = await collect_weather(
        req.lat,
        req.lon,
        date_utc,
        demo_mode=req.demo_mode,
        demo_source_a_mm=req.demo_source_a_mm,
        demo_source_b_mm=req.demo_source_b_mm,
        policy_id=req.policy_id,
    )
    tx_hash, output = run_stellar_report_and_settle(reading, req.policy_id)
    return SettleResponse(reading=reading, tx_hash=tx_hash, cli_output=output, dry_run=False)


@app.post("/settle/dry-run", response_model=SettleResponse)
async def settle_dry_run(req: SettleRequest) -> SettleResponse:
    """Build payload/hash without submitting a transaction."""
    date_utc = req.date_utc or utc_today()
    reading = await collect_weather(
        req.lat,
        req.lon,
        date_utc,
        demo_mode=req.demo_mode,
        demo_source_a_mm=req.demo_source_a_mm,
        demo_source_b_mm=req.demo_source_b_mm,
        policy_id=req.policy_id,
    )
    return SettleResponse(reading=reading, tx_hash=None, cli_output=None, dry_run=True)
