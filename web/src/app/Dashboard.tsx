"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Account,
  Contract,
  TransactionBuilder,
  BASE_FEE,
  nativeToScVal,
  rpc,
  scValToNative,
  xdr,
  Address,
} from "@stellar/stellar-sdk";
import { StellarWalletsKit } from "@creit.tech/stellar-wallets-kit/sdk";
import { Networks } from "@creit.tech/stellar-wallets-kit/types";
import { defaultModules } from "@creit.tech/stellar-wallets-kit/modules/utils";

type Preset = {
  name: string;
  lat: number;
  lon: number;
  thresholdMm: number;
};

type WeatherReading = {
  lat: number;
  lon: number;
  date_utc: string;
  source_a_name: string;
  source_a_mm: number;
  source_b_name: string;
  source_b_mm: number;
  settled_mm: number;
  observed_at_ms: number;
  payload: Record<string, unknown>;
  payload_hash_hex: string;
};

type SettleResponse = {
  reading: WeatherReading;
  tx_hash: string | null;
  cli_output: string | null;
  dry_run: boolean;
};

const PRESETS: Preset[] = [
  { name: "Aracoiaba-CE", lat: -4.376, lon: -38.81, thresholdMm: 20 },
  { name: "Quixada-CE", lat: -4.97, lon: -39.01, thresholdMm: 20 },
  { name: "Petrolina-PE", lat: -9.39, lon: -40.5, thresholdMm: 15 },
];

const RPC_URL =
  process.env.NEXT_PUBLIC_RPC_URL || "https://soroban-testnet.stellar.org";
const NETWORK_PASSPHRASE =
  process.env.NEXT_PUBLIC_NETWORK_PASSPHRASE ||
  "Test SDF Network ; September 2015";
const CONTRACT_ID = process.env.NEXT_PUBLIC_CONTRACT_ID || "";
const WORKER_URL =
  process.env.NEXT_PUBLIC_ORACLE_WORKER_URL || "http://localhost:8000";
const EXPLORER_BASE =
  process.env.NEXT_PUBLIC_EXPLORER_BASE_URL ||
  "https://stellar.expert/explorer/testnet";
const NATIVE_TOKEN_ID =
  process.env.NEXT_PUBLIC_NATIVE_TOKEN_ID ||
  "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";

function toE6(value: number): number {
  return Math.round(value * 1_000_000);
}

function stroopsToXlm(stroops: bigint): string {
  const sign = stroops < BigInt(0) ? "-" : "";
  const abs = stroops < BigInt(0) ? -stroops : stroops;
  const whole = abs / BigInt(10000000);
  const frac = (abs % BigInt(10000000)).toString().padStart(7, "0");
  return `${sign}${whole}.${frac}`;
}

function errMsg(e: unknown): string {
  if (e instanceof Error) return e.message;
  return String(e);
}

export default function Home() {
  const [address, setAddress] = useState<string>("");
  const [presetName, setPresetName] = useState(PRESETS[0].name);
  const [policyId, setPolicyId] = useState<string>("1");
  const [thresholdMm, setThresholdMm] = useState<string>("20");
  const [payoutXlm, setPayoutXlm] = useState<string>("10");
  const [divergenceMm, setDivergenceMm] = useState<string>("10");
  const [durationHours, setDurationHours] = useState<string>("24");
  const [poolBalance, setPoolBalance] = useState<string>("-");
  const [busy, setBusy] = useState<string>("");
  const [status, setStatus] = useState<string>("");
  const [weather, setWeather] = useState<WeatherReading | null>(null);
  const [receipt, setReceipt] = useState<{
    label: string;
    txHash?: string;
    payloadHash?: string;
    details?: string;
  } | null>(null);

  const preset = useMemo(
    () => PRESETS.find((p) => p.name === presetName) || PRESETS[0],
    [presetName],
  );

  useEffect(() => {
    StellarWalletsKit.init({
      network: Networks.TESTNET,
      modules: defaultModules(),
    });
  }, []);

  useEffect(() => {
    setThresholdMm(String(preset.thresholdMm));
  }, [preset]);

  const server = useMemo(() => new rpc.Server(RPC_URL), []);

  async function connectWallet() {
    setBusy("Connecting wallet...");
    setStatus("");
    try {
      const { address: addr } = await StellarWalletsKit.authModal();
      if (addr) {
        setAddress(addr);
        setStatus(`Wallet connected: ${addr}`);
      }
    } catch (e) {
      setStatus(`Wallet connection failed: ${errMsg(e)}`);
    } finally {
      setBusy("");
    }
  }

  async function refreshPoolBalance() {
    if (!CONTRACT_ID) {
      setStatus("Missing NEXT_PUBLIC_CONTRACT_ID.");
      return;
    }
    setBusy("Reading pool balance...");
    setStatus("");
    try {
      const token = new Contract(NATIVE_TOKEN_ID);
      const vault = new Address(CONTRACT_ID).toScVal();
      const tx = new TransactionBuilder(
        new Account("GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF", "0"),
        { fee: BASE_FEE, networkPassphrase: NETWORK_PASSPHRASE },
      )
        .addOperation(token.call("balance", vault))
        .setTimeout(30)
        .build();

      const sim = await server.simulateTransaction(tx);
      if (rpc.Api.isSimulationError(sim)) {
        throw new Error(sim.error);
      }
      const retval = sim.result?.retval;
      if (!retval) throw new Error("No balance result");
      const bal = scValToNative(retval) as bigint;
      setPoolBalance(`${stroopsToXlm(bal)} XLM`);
    } catch (e) {
      setStatus(`Could not read pool balance: ${errMsg(e)}`);
    } finally {
      setBusy("");
    }
  }

  async function signAndSend(contractCall: xdr.Operation) {
    if (!address) throw new Error("Connect a wallet first.");
    const source = await server.getAccount(address);
    const tx = new TransactionBuilder(source, {
      fee: BASE_FEE,
      networkPassphrase: NETWORK_PASSPHRASE,
    })
      .addOperation(contractCall)
      .setTimeout(60)
      .build();

    const prepared = await server.prepareTransaction(tx);
    const { signedTxXdr } = await StellarWalletsKit.signTransaction(prepared.toXDR(), {
      address,
      networkPassphrase: NETWORK_PASSPHRASE,
    });
    const signed = TransactionBuilder.fromXDR(signedTxXdr, NETWORK_PASSPHRASE);
    const send = await server.sendTransaction(signed);
    if (send.status === "ERROR") {
      throw new Error(`Send failed: ${JSON.stringify(send.errorResult)}`);
    }
    // poll
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 1500));
      const txRes = await server.getTransaction(send.hash);
      if (txRes.status === rpc.Api.GetTransactionStatus.SUCCESS) {
        return { hash: send.hash, result: txRes };
      }
      if (txRes.status === rpc.Api.GetTransactionStatus.FAILED) {
        throw new Error(`Transaction failed: ${send.hash}`);
      }
    }
    return { hash: send.hash, result: null };
  }

  async function createPolicy() {
    if (!CONTRACT_ID) {
      setStatus("Missing NEXT_PUBLIC_CONTRACT_ID.");
      return;
    }
    setBusy("Creating policy...");
    setStatus("");
    try {
      const contract = new Contract(CONTRACT_ID);
      const payoutStroops = BigInt(Math.round(Number(payoutXlm) * 10000000));
      const durationMs = BigInt(Math.round(Number(durationHours) * 3600 * 1000));
      const op = contract.call(
        "create_policy",
        new Address(address).toScVal(),
        nativeToScVal(toE6(preset.lat), { type: "i32" }),
        nativeToScVal(toE6(preset.lon), { type: "i32" }),
        nativeToScVal(Number(thresholdMm), { type: "u32" }),
        nativeToScVal(payoutStroops, { type: "i128" }),
        nativeToScVal(Number(divergenceMm), { type: "u32" }),
        nativeToScVal(durationMs, { type: "u64" }),
      );
      const { hash, result } = await signAndSend(op);
      let createdId = "";
      if (result && result.status === rpc.Api.GetTransactionStatus.SUCCESS) {
        const ret = result.returnValue;
        if (ret) createdId = String(scValToNative(ret));
      }
      if (createdId) setPolicyId(createdId);
      setReceipt({
        label: "Policy created",
        txHash: hash,
        details: createdId ? `Policy ID: ${createdId}` : "Policy created on-chain.",
      });
      setStatus(`Policy created. TX: ${hash}`);
    } catch (e) {
      setStatus(`Create policy failed: ${errMsg(e)}`);
    } finally {
      setBusy("");
    }
  }

  async function checkRealWeather() {
    setBusy("Checking real weather...");
    setStatus("");
    try {
      const resp = await fetch(`${WORKER_URL}/weather`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lat: preset.lat, lon: preset.lon }),
      });
      const data = (await resp.json()) as WeatherReading | { detail?: string };
      if (!resp.ok) {
        throw new Error((data as { detail?: string }).detail || "Worker error");
      }
      const reading = data as WeatherReading;
      setWeather(reading);
      setReceipt({
        label: "Real weather checked",
        payloadHash: reading.payload_hash_hex,
        details: `A=${reading.source_a_mm}mm B=${reading.source_b_mm}mm settled=${reading.settled_mm}mm`,
      });
      setStatus("Real weather fetched from Open-Meteo and NASA POWER.");
    } catch (e) {
      setStatus(`Weather check failed: ${errMsg(e)}`);
    } finally {
      setBusy("");
    }
  }

  async function simulateDrought() {
    setBusy("Submitting drought simulation...");
    setStatus("");
    try {
      const resp = await fetch(`${WORKER_URL}/settle`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          policy_id: Number(policyId),
          lat: preset.lat,
          lon: preset.lon,
          demo_mode: true,
          demo_source_a_mm: 2,
          demo_source_b_mm: 4,
        }),
      });
      const data = (await resp.json()) as SettleResponse | { detail?: string };
      if (!resp.ok) {
        throw new Error((data as { detail?: string }).detail || "Worker error");
      }
      const settled = data as SettleResponse;
      setWeather(settled.reading);
      setReceipt({
        label: "Drought simulation submitted (oracle signed)",
        txHash: settled.tx_hash || undefined,
        payloadHash: settled.reading.payload_hash_hex,
        details: `settled=${settled.reading.settled_mm}mm threshold=${thresholdMm}mm`,
      });
      setStatus(
        settled.tx_hash
          ? `Drought simulation sent. TX: ${settled.tx_hash}`
          : "Drought simulation processed (see receipt).",
      );
      await refreshPoolBalance();
    } catch (e) {
      setStatus(`Drought simulation failed: ${errMsg(e)}`);
    } finally {
      setBusy("");
    }
  }

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-7xl px-6 py-10">
        <header className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="mb-2 text-sm uppercase tracking-[0.2em] text-emerald-300">
              Stellar Testnet / Protocol 30 Bell
            </p>
            <h1 className="text-4xl font-semibold tracking-tight">DryTrigger</h1>
            <p className="mt-2 max-w-3xl text-slate-300">
              Parametric drought insurance with a multisource Weather Guard
              (Open-Meteo + NASA POWER). Automatic on-chain payout when
              settled rainfall falls below the policy threshold.
            </p>
          </div>
          <div className="flex gap-3">
            <button
              onClick={connectWallet}
              className="rounded-lg bg-emerald-400 px-4 py-2 font-medium text-slate-950 hover:bg-emerald-300 disabled:opacity-50"
              disabled={!!busy}
            >
              {address ? "Wallet Connected" : "Connect Wallet"}
            </button>
            <button
              onClick={refreshPoolBalance}
              className="rounded-lg border border-slate-700 px-4 py-2 hover:bg-slate-900 disabled:opacity-50"
              disabled={!!busy}
            >
              Refresh Pool
            </button>
          </div>
        </header>

        <div className="mb-6 grid gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="text-sm text-slate-400">Contract ID</div>
            <div className="mt-1 break-all font-mono text-xs text-slate-200">
              {CONTRACT_ID || "Not configured"}
            </div>
            {CONTRACT_ID && (
              <a
                className="mt-2 inline-block text-sm text-emerald-300 underline"
                href={`${EXPLORER_BASE}/contract/${CONTRACT_ID}`}
                target="_blank"
                rel="noreferrer"
              >
                View on Stellar Expert
              </a>
            )}
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="text-sm text-slate-400">Pool Liquidity (native XLM)</div>
            <div className="mt-1 text-2xl font-semibold">{poolBalance}</div>
            <div className="mt-1 text-xs text-slate-400">Vault token: {NATIVE_TOKEN_ID.slice(0, 8)}...</div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="text-sm text-slate-400">Connected Wallet</div>
            <div className="mt-1 break-all font-mono text-xs text-slate-200">
              {address || "Not connected"}
            </div>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
            <h2 className="text-xl font-semibold">1. Create Policy</h2>
            <p className="mt-1 text-sm text-slate-400">
              Regional preset, threshold and payout are recorded on-chain.
            </p>

            <div className="mt-4 grid gap-4">
              <label className="grid gap-1 text-sm">
                <span className="text-slate-300">Regional preset</span>
                <select
                  value={presetName}
                  onChange={(e) => setPresetName(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
                >
                  {PRESETS.map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.name} ({p.lat}, {p.lon})
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-4">
                <label className="grid gap-1 text-sm">
                  <span className="text-slate-300">Threshold (mm)</span>
                  <input
                    value={thresholdMm}
                    onChange={(e) => setThresholdMm(e.target.value)}
                    className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
                    type="number"
                    min="0"
                  />
                </label>
                <label className="grid gap-1 text-sm">
                  <span className="text-slate-300">Payout (XLM)</span>
                  <input
                    value={payoutXlm}
                    onChange={(e) => setPayoutXlm(e.target.value)}
                    className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
                    type="number"
                    min="0"
                    step="0.1"
                  />
                </label>
                <label className="grid gap-1 text-sm">
                  <span className="text-slate-300">Max divergence (mm)</span>
                  <input
                    value={divergenceMm}
                    onChange={(e) => setDivergenceMm(e.target.value)}
                    className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
                    type="number"
                    min="0"
                  />
                </label>
                <label className="grid gap-1 text-sm">
                  <span className="text-slate-300">Duration (hours)</span>
                  <input
                    value={durationHours}
                    onChange={(e) => setDurationHours(e.target.value)}
                    className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
                    type="number"
                    min="1"
                  />
                </label>
              </div>

              <button
                onClick={createPolicy}
                disabled={!!busy || !address}
                className="rounded-lg bg-sky-400 px-4 py-2 font-medium text-slate-950 hover:bg-sky-300 disabled:opacity-50"
              >
                Create Policy (wallet signed)
              </button>
              <p className="text-xs text-slate-400">
                Requires a connected wallet on Stellar Testnet. The connected wallet is the farmer address.
              </p>
            </div>
          </section>

          <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
            <h2 className="text-xl font-semibold">2. Weather Guard Check</h2>
            <p className="mt-1 text-sm text-slate-400">
              Real mode fetches Open-Meteo + NASA POWER. Demo mode submits an
              oracle-signed drought report below the threshold.
            </p>

            <div className="mt-4 grid gap-4">
              <label className="grid gap-1 text-sm">
                <span className="text-slate-300">Policy ID to settle</span>
                <input
                  value={policyId}
                  onChange={(e) => setPolicyId(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
                  type="number"
                  min="1"
                />
              </label>

              <div className="flex flex-wrap gap-3">
                <button
                  onClick={checkRealWeather}
                  disabled={!!busy}
                  className="rounded-lg border border-emerald-400/60 px-4 py-2 text-emerald-200 hover:bg-emerald-950/40 disabled:opacity-50"
                >
                  Verificar Clima Real
                </button>
                <button
                  onClick={simulateDrought}
                  disabled={!!busy}
                  className="rounded-lg bg-amber-400 px-4 py-2 font-medium text-slate-950 hover:bg-amber-300 disabled:opacity-50"
                >
                  Simular Seca (Modo Demo)
                </button>
              </div>

              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-sm">
                <div className="font-medium text-slate-200">Latest weather reading</div>
                {weather ? (
                  <div className="mt-2 space-y-1 text-slate-300">
                    <div>Preset: {preset.name} ({preset.lat}, {preset.lon})</div>
                    <div>Date (UTC): {weather.date_utc}</div>
                    <div>Source A ({weather.source_a_name}): {weather.source_a_mm} mm</div>
                    <div>Source B ({weather.source_b_name}): {weather.source_b_mm} mm</div>
                    <div>Settled (average): {weather.settled_mm} mm</div>
                    <div className="break-all font-mono text-xs text-slate-400">
                      payload_hash: {weather.payload_hash_hex}
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 text-slate-400">No reading yet.</p>
                )}
              </div>
            </div>
          </section>
        </div>

        <section className="mt-6 rounded-xl border border-slate-800 bg-slate-900/60 p-5">
          <h2 className="text-xl font-semibold">3. On-chain Receipt</h2>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4 text-sm">
              <div className="text-slate-400">Status</div>
              <div className="mt-1 text-slate-100">{busy || status || "Ready."}</div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4 text-sm">
              <div className="text-slate-400">Receipt</div>
              {receipt ? (
                <div className="mt-2 space-y-1">
                  <div className="font-medium text-slate-100">{receipt.label}</div>
                  {receipt.details && <div className="text-slate-300">{receipt.details}</div>}
                  {receipt.payloadHash && (
                    <div className="break-all font-mono text-xs text-slate-400">
                      payload_hash: {receipt.payloadHash}
                    </div>
                  )}
                  {receipt.txHash && (
                    <a
                      className="inline-block text-emerald-300 underline"
                      href={`${EXPLORER_BASE}/tx/${receipt.txHash}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      View TX on Stellar Expert
                    </a>
                  )}
                </div>
              ) : (
                <p className="mt-2 text-slate-400">No receipt yet.</p>
              )}
            </div>
          </div>
        </section>

        <footer className="mt-8 text-xs text-slate-500">
          <p>
            Demo note: "Simular Seca (Modo Demo)" sends an oracle-signed report below the threshold
            through the DryTrigger oracle worker to demonstrate automatic payout on Testnet.
            Real weather mode reads Open-Meteo and NASA POWER.
          </p>
        </footer>
      </div>
    </main>
  );
}
