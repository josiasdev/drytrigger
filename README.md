# DryTrigger

Parametric drought insurance on Stellar (Protocol 30 "Bell"). DryTrigger automates payouts to smallholder farmers when verified rainfall stays below a policy threshold, using a multisource Weather Guard oracle (Open-Meteo + NASA POWER), a Soroban smart contract, and on-chain stablecoin settlement.

Built for Stellar Hacks: Full Orbit (2026).

## Problem

Agricultural drought insurance in regions such as the Brazilian semiarid (Ceara, Pernambuco and similar areas in the Global South) is slow and bureaucratic. Claims can take months of manual inspection. Small producers need fast, objective, and transparent payouts.

## Solution

DryTrigger uses a parametric policy:

- A policy defines location (`lat/lon`), rainfall threshold (`threshold_mm`), payout amount, divergence limit, and duration.
- An authorized oracle worker fetches rainfall from two independent sources (Open-Meteo and NASA POWER).
- The worker submits a signed on-chain report with a SHA-256 payload hash.
- The Soroban contract applies Weather Guard rules and settles automatically:
  - freshness check (`observed_at_ms` vs `max_staleness_ms`)
  - source divergence check (`|source_a_mm - source_b_mm| <= max_divergence_mm`)
  - settled rainfall = `(source_a_mm + source_b_mm) / 2`
  - if `settled_mm < threshold_mm`, the contract transfers the payout to the farmer wallet

## Architecture

```text
[Open-Meteo API]   [NASA POWER API]   (real rainfall by lat/lon)
        \                /
         v              v
  [Oracle Worker (Python / FastAPI)]
   - Fetch accumulated precipitation (mm)
   - Build canonical JSON + SHA-256 payload_hash
   - Sign and submit report_and_settle() to Testnet
                 |
                 v
  [Soroban Contract: drytrigger_vault]
   - Validate authorized oracle signature
   - Check freshness (observed_at_ms vs max_staleness_ms)
   - Check divergence (|source_a - source_b| <= max_divergence_mm)
   - Compute settled_mm = (source_a + source_b) / 2
   - If settled_mm < threshold_mm -> automatic payout to farmer
                 |
                 v
  [Web Dashboard (Next.js)]
   - Regional presets (Aracoiaba-CE, Quixada-CE, Petrolina-PE)
   - Policy creation and pool liquidity view
   - Actions: "Check Real Weather" and "Simulate Drought (Demo Mode)"
   - On-chain receipt, payload hash, Stellar Expert link
```

## Repository Structure

```text
drytrigger/
├── contracts/
│   └── drytrigger_vault/
│       ├── Cargo.toml
│       └── src/
│           ├── lib.rs          # Core contract + Weather Guard logic
│           └── test.rs         # Unit tests (payout, no drought, divergence, stale)
├── oracle-worker/              # FastAPI worker (planned)
├── web/                        # Next.js dashboard (planned)
├── drytrigger_hackathon_plan.md
└── README.md
```

## Smart Contract (Soroban)

Contract: `drytrigger_vault` (`contracts/drytrigger_vault`)

Public interface:

- `init(admin, oracle, token, max_staleness_ms)`: configure vault parameters.
- `fund_pool(sponsor, amount)`: deposit liquidity into the payout pool.
- `create_policy(farmer, lat_e6, lon_e6, threshold_mm, payout_amount, max_divergence_mm, duration_ms) -> u64`: open an active parametric policy.
- `report_and_settle(oracle, policy_id, source_a_mm, source_b_mm, payload_hash, observed_at_ms) -> bool`: apply Weather Guard rules and transfer `payout_amount` automatically when `settled_mm < threshold_mm`.
- `get_policy(policy_id) -> Policy`: return policy state.
- `get_report(policy_id) -> Option<WeatherReport>`: return the latest oracle report and payload hash.

## Transparency (Real vs. Simulated)

- **Live Weather Mode (real):** fetches real precipitation from Open-Meteo and NASA POWER for the selected coordinates.
- **Demo Drought Mode (simulated):** clearly labeled in the UI and docs. It sends a simulated drought reading below the threshold to demonstrate automatic payout on Stellar Testnet.

This follows the project honesty rule: simulated demo payouts are never presented as real-world drought events.

## Live Deployment

- **Web app (Vercel):** https://drytrigger-web.vercel.app
- **Oracle worker (Render, Free):** https://drytrigger-oracle-worker-uhfh.onrender.com
- **Worker health check:** https://drytrigger-oracle-worker-uhfh.onrender.com/health

Deployment config:
- `render.yaml` (Render Blueprint)
- `DEPLOY.md` (step-by-step free deploy guide)

## How to Run

One-command run (worker + web):

```bash
docker compose up --build
```

Services:
- Web dashboard: http://localhost:3000
- Oracle worker: http://localhost:8000/health

Contract tests:

```bash
cargo test --manifest-path contracts/drytrigger_vault/Cargo.toml
```

Oracle worker tests:

```bash
cd oracle-worker
python3 -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
pytest -q
```

Web build:

```bash
cd web
npm install
npm run build
```

For local setup details and on-chain oracle configuration, see `AGENTS.md`.

## Tech Stack

- Smart contract: Rust + `soroban-sdk 30.0.0`
- Tooling: `stellar-cli 30.0.1` (target network: Stellar Testnet, Protocol 30 "Bell")
- Frontend: Next.js + Tailwind CSS + `@stellar/stellar-sdk 17.4.0` + Stellar Wallets Kit
- Oracle worker: Python + FastAPI + Open-Meteo + NASA POWER
- Deploy: Vercel (web) + Render (oracle worker)

## On-Chain Evidence (Testnet)

- Contract ID (`drytrigger_vault`): `CCC472W4MM5YPHORGOSGJVXQXHBVIDGMTW6TAK5U5DTJTIUANIWW5QKP`
- WASM upload TX: `a4a3621c2f5db107aad21d716bdf1457d772c77fc6ab17722d2bd9208a2807b7`
  - https://stellar.expert/explorer/testnet/tx/a4a3621c2f5db107aad21d716bdf1457d772c77fc6ab17722d2bd9208a2807b7
- Contract deploy TX: `c36b6745158b1484a03e0dea7dd01cc45391547d04d3a7c6df22f31fc78e8b37`
  - https://stellar.expert/explorer/testnet/tx/c36b6745158b1484a03e0dea7dd01cc45391547d04d3a7c6df22f31fc78e8b37
- TX Hash #1 (init): `4ad34d4b42eba632feb41d92b2c4a31752c867acf006fcbecca72d4e63f23f05`
  - https://stellar.expert/explorer/testnet/tx/4ad34d4b42eba632feb41d92b2c4a31752c867acf006fcbecca72d4e63f23f05
- TX Hash #1 (fund_pool): `203b65f40450b7ebf5d0e8edc3639b3de2aae6ab94e8f18729d61a18c9bab40b`
  - https://stellar.expert/explorer/testnet/tx/203b65f40450b7ebf5d0e8edc3639b3de2aae6ab94e8f18729d61a18c9bab40b
- TX Hash #2 (create_policy): `98a4f5581b61980897b708fb073c05e6e33e5296b1e81eefc0f4fc79a7dd6bb3`
  - https://stellar.expert/explorer/testnet/tx/98a4f5581b61980897b708fb073c05e6e33e5296b1e81eefc0f4fc79a7dd6bb3
- TX Hash #3 (`report_and_settle` payout): `32ef90436d094550ee32d1e631c2bb4f9b9df1b93e853b30334265e5a04176e1`
  - https://stellar.expert/explorer/testnet/tx/32ef90436d094550ee32d1e631c2bb4f9b9df1b93e853b30334265e5a04176e1

Testnet demo config (public): admin/oracle `GDWLZNXYLZC2XELF22SBMN25QZFMAXSCS6UH7DQC2QNSTKXKTPJNAJDA`, token (native SAC) `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`, `max_staleness_ms=3600000`.

## Security Notes

- No private keys or secrets are committed to this repository.
- Use `.env.example` files for configuration templates (to be added with the worker/web setup).
- On-chain behavior is verifiable through contract source, tests, and Testnet transaction hashes.

## Demo Video

- Pitch demo video (EN): `out/drytrigger_demo_pitch_en_fixed.mp4` (generated locally)

## License

TBD.

## Author

Josias Batista

- GitHub: https://github.com/josiasdev
- LinkedIn: https://www.linkedin.com/in/josias-batista/
- Portfolio: https://josias-batista-portfolio.vercel.app
