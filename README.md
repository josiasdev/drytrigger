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

- **Real weather mode (planned):** fetch real precipitation from Open-Meteo and NASA POWER for selected coordinates.
- **Drought simulation mode (planned, demo):** clearly labeled in the UI and docs. It allows judges to submit an oracle reading below the threshold to trigger an automatic payout on Testnet on demand.

Current status: Day 1 contract and tests are implemented. Oracle worker, web dashboard, and Docker packaging are planned in the next phases.

## How to Run

Run the contract tests (current Day 1 deliverable):

```bash
cargo test --manifest-path contracts/drytrigger_vault/Cargo.toml
```

Full stack one-command run (`docker-compose`) will be added when the oracle worker and web dashboard are integrated.

## Tech Stack

- Smart contract: Rust + `soroban-sdk 30.0.0`
- Tooling: `stellar-cli 30.0.1` (target network: Stellar Testnet, Protocol 30 "Bell")
- Frontend (planned): Next.js + Tailwind CSS + `@stellar/stellar-sdk 17.4.0` (Node 22.12+) + Stellar Wallets Kit
- Oracle worker (planned): Python + FastAPI + Open-Meteo + NASA POWER

## On-Chain Evidence (Testnet)

Pending deployment. This section will be updated with:

- Contract ID (`drytrigger_vault`)
- TX Hash #1: contract initialization / pool funding
- TX Hash #2: policy creation
- TX Hash #3: `report_and_settle` triggering automatic payout
- Stellar Expert links for each transaction

## Security Notes

- No private keys or secrets are committed to this repository.
- Use `.env.example` files for configuration templates (to be added with the worker/web setup).
- On-chain behavior is verifiable through contract source, tests, and Testnet transaction hashes.

## License

TBD.
