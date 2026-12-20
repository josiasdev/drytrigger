# Deploy (Free)

This project can be deployed for free with:

- **Web (Next.js)**: Vercel
- **Oracle worker (FastAPI)**: Render

The Soroban contract is already deployed on Stellar Testnet.

## 1. Deploy the oracle worker on Render

1. Push this repository to GitHub.
2. In Render, create a new **Blueprint** or **Web Service** from the repo.
3. If using Blueprint, Render will read `render.yaml`.
4. If creating manually, use:
   - Root Directory: `oracle-worker`
   - Build Command: `pip install -r requirements.txt`
   - Start Command: `uvicorn main:app --host 0.0.0.0 --port $PORT`
5. Set environment variables (if not using Blueprint):
   - `STELLAR_NETWORK=testnet`
   - `STELLAR_RPC_URL=https://soroban-testnet.stellar.org`
   - `STELLAR_NETWORK_PASSPHRASE=Test SDF Network ; September 2015`
   - `DRYTRIGGER_CONTRACT_ID=CCC472W4MM5YPHORGOSGJVXQXHBVIDGMTW6TAK5U5DTJTIUANIWW5QKP`
   - `ALLOWED_ORIGIN_REGEX=https://.*\.vercel\.app`
6. After deploy, copy the worker URL (example: `https://drytrigger-oracle-worker.onrender.com`).

Notes:
- `/health` and `/weather` work on the free Python service.
- Real on-chain `/settle` requires `ORACLE_IDENTITY` or `ORACLE_SECRET_KEY` and the `stellar` CLI available in the runtime. The default Render Python service does not include the Stellar CLI.

## 2. Deploy the web app on Vercel

1. In Vercel, click **Add New Project** and import the same GitHub repo.
2. Set **Root Directory** to `web`.
3. Keep the default Next.js build settings.
4. Add environment variables:

```env
NEXT_PUBLIC_STELLAR_NETWORK=testnet
NEXT_PUBLIC_RPC_URL=https://soroban-testnet.stellar.org
NEXT_PUBLIC_NETWORK_PASSPHRASE=Test SDF Network ; September 2015
NEXT_PUBLIC_CONTRACT_ID=CCC472W4MM5YPHORGOSGJVXQXHBVIDGMTW6TAK5U5DTJTIUANIWW5QKP
NEXT_PUBLIC_ORACLE_WORKER_URL=https://YOUR-RENDER-WORKER.onrender.com
NEXT_PUBLIC_EXPLORER_BASE_URL=https://stellar.expert/explorer/testnet
NEXT_PUBLIC_NATIVE_TOKEN_ID=CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC
```

5. Deploy.

## 3. Test

- Open the Vercel URL.
- Click **Refresh pool**.
- Click **Check live weather**.
- Connect a funded Stellar Testnet wallet before creating a policy.

## Local free run

```bash
docker compose up --build
```
