# AGENTS.md (DryTrigger)

Instructions for judges and AI agents to run and evaluate DryTrigger.

## Project

DryTrigger is a parametric drought insurance prototype on Stellar Testnet (Protocol 30 "Bell").
It uses a Soroban contract (`drytrigger_vault`) and a multisource Weather Guard oracle (Open-Meteo + NASA POWER).

## What is real

- Real Soroban contract deployed on Stellar Testnet.
- Real unit tests for payout, no-payout, divergence block, and stale-report block.
- Real weather API integration in `oracle-worker` (Open-Meteo + NASA POWER).
- Real on-chain `report_and_settle` submission path via `stellar contract invoke` when oracle signer is configured.

## What is simulated (clearly labeled)

- "Simular Seca (Modo Demo)" sends a demo drought reading below threshold through the oracle worker to demonstrate automatic payout on Testnet.

## One-command run (judge flow)

From a clean clone:

```bash
docker compose up --build
```

Services:
- Web dashboard: http://localhost:3000
- Oracle worker API: http://localhost:8000/health

Notes:
- Docker brings up the full UI + worker API.
- Real weather check works without secrets.
- Demo drought settlement (`/settle`) requires an authorized oracle signer configured locally (see "On-chain settle" below). `/settle/dry-run` works without secrets.

## Local run (without Docker)

### 1) Contract tests

```bash
cargo test --manifest-path contracts/drytrigger_vault/Cargo.toml
```

### 2) Oracle worker

```bash
cd oracle-worker
cp .env.example .env
python3 -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

### 3) Web dashboard

```bash
cd web
cp .env.example .env.local
npm install
npm run dev
```

## On-chain settle (optional local config)

To submit real `report_and_settle` transactions from the worker, configure `oracle-worker/.env`:

- `ORACLE_IDENTITY=<stellar-cli identity name>` (recommended), or `ORACLE_SECRET_KEY=<S...>`
- `ORACLE_ADDRESS=<public G... address of the authorized oracle>`

Never commit `.env` files or secret keys.

## Testnet evidence

- Contract ID: `CCC472W4MM5YPHORGOSGJVXQXHBVIDGMTW6TAK5U5DTJTIUANIWW5QKP`
- Init TX: `4ad34d4b42eba632feb41d92b2c4a31752c867acf006fcbecca72d4e63f23f05`
- Fund pool TX: `203b65f40450b7ebf5d0e8edc3639b3de2aae6ab94e8f18729d61a18c9bab40b`
- Create policy TX: `98a4f5581b61980897b708fb073c05e6e33e5296b1e81eefc0f4fc79a7dd6bb3`
- Report and settle payout TX: `32ef90436d094550ee32d1e631c2bb4f9b9df1b93e853b30334265e5a04176e1`

See `README.md` for full links and details.
