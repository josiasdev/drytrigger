# DryTrigger Web

Frontend dashboard for DryTrigger, a parametric drought insurance prototype on Stellar Testnet.

This app allows users to connect a Stellar wallet, create a policy, check live weather data, and trigger a demo drought settlement flow.

## Requirements

- Node.js 22.12 or newer
- npm
- A running DryTrigger oracle worker (for weather checks and demo settlement)

## Setup

```bash
cd web
cp .env.example .env.local
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

## Environment variables

The frontend reads these values from `.env.local`:

- `NEXT_PUBLIC_STELLAR_NETWORK`: Stellar network name (default: `testnet`)
- `NEXT_PUBLIC_RPC_URL`: Soroban RPC URL
- `NEXT_PUBLIC_NETWORK_PASSPHRASE`: Stellar network passphrase
- `NEXT_PUBLIC_CONTRACT_ID`: DryTrigger contract ID
- `NEXT_PUBLIC_ORACLE_WORKER_URL`: Oracle worker base URL
- `NEXT_PUBLIC_EXPLORER_BASE_URL`: Stellar Explorer base URL
- `NEXT_PUBLIC_NATIVE_TOKEN_ID`: Native token contract ID used for pool balance reads

## Available scripts

```bash
npm run dev
npm run build
npm run start
npm run lint
```

## Demo modes

- **Check live weather**: fetches real rainfall data from the oracle worker (Open-Meteo and NASA POWER).
- **Simulate drought (demo)**: sends a simulated drought report through the oracle worker to demonstrate the on-chain payout flow on Stellar Testnet.

The demo drought mode is a test input. It does not represent a real drought event.

## Notes

- No private keys or secrets should be committed.
- For the full project setup (contract, oracle worker, Docker), see the repository root `README.md`.
