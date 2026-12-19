import os

import pytest
import respx
from httpx import AsyncClient, Response
from fastapi.testclient import TestClient

# Ensure deterministic config for tests
os.environ.setdefault("DRYTRIGGER_CONTRACT_ID", "CCC472W4MM5YPHORGOSGJVXQXHBVIDGMTW6TAK5U5DTJTIUANIWW5QKP")
os.environ.setdefault("ORACLE_ADDRESS", "GDWLZNXYLZC2XELF22SBMN25QZFMAXSCS6UH7DQC2QNSTKXKTPJNAJDA")
os.environ.setdefault("ORACLE_IDENTITY", "drytrigger-deployer")

import main  # noqa: E402


def test_canonical_json_is_deterministic():
    a = {"b": 1, "a": 2}
    b = {"a": 2, "b": 1}
    assert main.canonical_json(a) == main.canonical_json(b)
    assert main.canonical_json(a) == '{"a":2,"b":1}'


def test_sha256_hex_deterministic():
    payload = {"policy_id": 1, "source_a_mm": 10, "source_b_mm": 12}
    h1 = main.sha256_hex(payload)
    h2 = main.sha256_hex(payload)
    assert h1 == h2
    assert len(h1) == 64


def test_build_payload_contains_expected_fields():
    payload = main.build_payload(
        policy_id=7,
        lat=-4.376,
        lon=-38.81,
        date_utc="2026-12-21",
        source_a_name="open_meteo",
        source_a_mm=10,
        source_b_name="nasa_power",
        source_b_mm=12,
        observed_at_ms=1700000000000,
        demo_mode=False,
    )
    assert payload["policy_id"] == 7
    assert payload["source_a_mm"] == 10
    assert payload["source_b_mm"] == 12
    assert payload["demo_mode"] is False
    assert payload["version"] == "drytrigger-v1"


@respx.mock
@pytest.mark.asyncio
async def test_collect_weather_real_mode_averages_sources():
    lat, lon, date_utc = -4.376, -38.81, "2026-12-21"
    respx.get(main.OPEN_METEO_BASE_URL).mock(
        return_value=Response(
            200,
            json={"daily": {"precipitation_sum": [10.2]}},
        )
    )
    respx.get(main.NASA_POWER_BASE_URL).mock(
        return_value=Response(
            200,
            json={"properties": {"parameter": {"PRECTOTCORR": {"20261221": 12.4}}}},
        )
    )

    reading = await main.collect_weather(lat, lon, date_utc, policy_id=1)

    assert reading.source_a_mm == 10
    assert reading.source_b_mm == 12
    assert reading.settled_mm == 11
    assert reading.source_a_name == "open_meteo"
    assert reading.source_b_name == "nasa_power"
    assert len(reading.payload_hash_hex) == 64


@pytest.mark.asyncio
async def test_collect_weather_demo_mode_no_http():
    reading = await main.collect_weather(
        -4.376,
        -38.81,
        "2026-12-21",
        demo_mode=True,
        demo_source_a_mm=3,
        demo_source_b_mm=5,
        policy_id=99,
    )
    assert reading.source_a_mm == 3
    assert reading.source_b_mm == 5
    assert reading.settled_mm == 4
    assert reading.payload["demo_mode"] is True
    assert reading.payload["policy_id"] == 99


def test_health_endpoint():
    client = TestClient(main.app)
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}


def test_run_stellar_report_and_settle_parses_tx_hash(monkeypatch):
    reading = main.WeatherReading(
        lat=-4.376,
        lon=-38.81,
        date_utc="2026-12-21",
        source_a_name="demo_open_meteo",
        source_a_mm=1,
        source_b_name="demo_nasa_power",
        source_b_mm=2,
        settled_mm=1,
        observed_at_ms=1700000000000,
        payload={"policy_id": 1},
        payload_hash_hex="a" * 64,
    )

    class Result:
        returncode = 0
        stdout = "✅ Transaction submitted successfully!\nhttps://stellar.expert/explorer/testnet/tx/" + ("b" * 64) + "\n"
        stderr = ""

    monkeypatch.setattr(main.subprocess, "run", lambda *a, **k: Result())
    monkeypatch.setattr(main, "DRYTRIGGER_CONTRACT_ID", "CCC472W4MM5YPHORGOSGJVXQXHBVIDGMTW6TAK5U5DTJTIUANIWW5QKP")
    monkeypatch.setattr(main, "ORACLE_IDENTITY", "drytrigger-deployer")
    monkeypatch.setattr(main, "ORACLE_SECRET_KEY", "")
    monkeypatch.setattr(main, "ORACLE_ADDRESS", "GDWLZNXYLZC2XELF22SBMN25QZFMAXSCS6UH7DQC2QNSTKXKTPJNAJDA")

    tx_hash, output = main.run_stellar_report_and_settle(reading, 1)
    assert tx_hash == "b" * 64
    assert "Transaction submitted successfully" in output


@respx.mock
def test_settle_dry_run_builds_hash_without_tx():
    lat, lon = -4.376, -38.81
    respx.get(main.OPEN_METEO_BASE_URL).mock(
        return_value=Response(200, json={"daily": {"precipitation_sum": [0.0]}})
    )
    respx.get(main.NASA_POWER_BASE_URL).mock(
        return_value=Response(
            200,
            json={"properties": {"parameter": {"PRECTOTCORR": {"20261221": 1.0}}}},
        )
    )

    client = TestClient(main.app)
    resp = client.post(
        "/settle/dry-run",
        json={
            "policy_id": 1,
            "lat": lat,
            "lon": lon,
            "date_utc": "2026-12-21",
            "demo_mode": False,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["dry_run"] is True
    assert body["tx_hash"] is None
    assert body["reading"]["settled_mm"] == 0
    assert len(body["reading"]["payload_hash_hex"]) == 64
