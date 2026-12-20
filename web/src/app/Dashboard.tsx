"use client";

import { useEffect, useMemo, useState } from "react";
import DryTriggerLogo from "@/components/DryTriggerLogo";
import {
  Account,
  Contract,
  TransactionBuilder,
  BASE_FEE,
  nativeToScVal,
  rpc,
  scValToNative,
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

type PolicyRow = {
  id: string;
  location: string;
  thresholdMm: number;
  payoutXlm: string;
  status: "Active" | "Paid out" | "Expired";
  txHash?: string;
};

const PRESETS: Preset[] = [
  { name: "Aracoiaba, CE", lat: -4.376, lon: -38.81, thresholdMm: 20 },
  { name: "Quixada, CE", lat: -4.97, lon: -39.01, thresholdMm: 20 },
  { name: "Petrolina, PE", lat: -9.39, lon: -40.5, thresholdMm: 15 },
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

function shortAddr(value: string): string {
  if (!value) return "Not connected";
  if (value.length <= 14) return value;
  return `${value.slice(0, 6)}...${value.slice(-6)}`;
}

function formatDate(ms: number): string {
  if (!ms) return "Not available";
  try {
    return new Date(ms).toLocaleString("en-US", { timeZone: "UTC" }) + " UTC";
  } catch {
    return String(ms);
  }
}

function statusStyle(status: PolicyRow["status"]) {
  if (status === "Paid out") {
    return "bg-[#FEF9C3] text-[#854D0E] border-[#FDE047]";
  }
  if (status === "Expired") {
    return "bg-[#F5F5F4] text-[#57534E] border-[#E7E5E4]";
  }
  return "bg-[#F0FDF4] text-[#166534] border-[#BBF7D0]";
}

export default function Dashboard() {
  const [address, setAddress] = useState<string>("");
  const [presetName, setPresetName] = useState(PRESETS[1].name);
  const [policyId, setPolicyId] = useState<string>("1");
  const [thresholdMm, setThresholdMm] = useState<string>("20");
  const [payoutXlm, setPayoutXlm] = useState<string>("1");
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
  const [policies, setPolicies] = useState<PolicyRow[]>([]);

  const preset = useMemo(
    () => PRESETS.find((p) => p.name === presetName) || PRESETS[0],
    [presetName],
  );

  useEffect(() => {
    const network =
      (process.env.NEXT_PUBLIC_STELLAR_NETWORK || "testnet").toLowerCase() === "public" ||
      (process.env.NEXT_PUBLIC_STELLAR_NETWORK || "testnet").toLowerCase() === "mainnet"
        ? Networks.PUBLIC
        : Networks.TESTNET;
    StellarWalletsKit.init({
      network,
      modules: defaultModules(),
    });
  }, []);

  useEffect(() => {
    setThresholdMm(String(preset.thresholdMm));
  }, [preset]);

  const server = useMemo(() => new rpc.Server(RPC_URL), []);

  const reservedStroops = useMemo(() => {
    return policies
      .filter((p) => p.status === "Active")
      .reduce((sum, p) => sum + BigInt(Math.round(Number(p.payoutXlm) * 10000000)), BigInt(0));
  }, [policies]);

  const availableXlm = useMemo(() => {
    if (poolBalance === "-") return "-";
    const total = Number(poolBalance.replace(" XLM", ""));
    if (Number.isNaN(total)) return "-";
    const reserved = Number(reservedStroops) / 10000000;
    const available = Math.max(0, total - reserved);
    return `${available.toFixed(7)} XLM`;
  }, [poolBalance, reservedStroops]);

  async function connectWallet() {
    setBusy("Connecting wallet...");
    setStatus("");
    try {
      const { address: addr } = await StellarWalletsKit.authModal();
      if (addr) {
        setAddress(addr);
        setStatus(`Wallet connected: ${shortAddr(addr)}`);
      }
    } catch (e) {
      setStatus(`Wallet connection failed: ${errMsg(e)}`);
    } finally {
      setBusy("");
    }
  }

  async function refreshPoolBalance() {
    if (!CONTRACT_ID) {
      setStatus("Missing contract configuration.");
      return;
    }
    setBusy("Loading pool...");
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

  async function getSourceAccount(accountAddress: string) {
    try {
      return await server.getAccount(accountAddress);
    } catch (e) {
      const message = errMsg(e).toLowerCase();
      if (message.includes("not found") || message.includes("resource missing")) {
        throw new Error(
          `Account not found on ${NETWORK_PASSPHRASE.includes("Test") ? "Stellar Testnet" : "the configured network"}: ${accountAddress}. Fund this account on the same network as the app, then try again.`
        );
      }
      throw e;
    }
  }

  async function signAndSend(contractCall: any) {
    if (!address) throw new Error("Connect a wallet first.");
    const source = await getSourceAccount(address);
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
      setStatus("Missing contract configuration.");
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
      if (createdId) {
        setPolicyId(createdId);
        setPolicies((prev) => [
          {
            id: createdId,
            location: preset.name,
            thresholdMm: Number(thresholdMm),
            payoutXlm: Number(payoutXlm).toFixed(2),
            status: "Active",
            txHash: hash,
          },
          ...prev.filter((p) => p.id !== createdId),
        ]);
      }
      setReceipt({
        label: "Policy created",
        txHash: hash,
        details: createdId ? `Policy ID: ${createdId}` : "Policy created on Stellar Testnet.",
      });
      setStatus(`Policy created. Transaction: ${hash}`);
    } catch (e) {
      setStatus(`Create policy failed: ${errMsg(e)}`);
    } finally {
      setBusy("");
    }
  }

  async function checkLiveWeather() {
    setBusy("Checking live weather...");
    setStatus("");
    try {
      const resp = await fetch(`${WORKER_URL}/weather`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lat: preset.lat, lon: preset.lon }),
      });
      const data = (await resp.json()) as WeatherReading | { detail?: string };
      if (!resp.ok) {
        throw new Error((data as { detail?: string }).detail || "Weather service error");
      }
      const reading = data as WeatherReading;
      setWeather(reading);
      setReceipt({
        label: "Live weather checked",
        payloadHash: reading.payload_hash_hex,
        details: `Open-Meteo: ${reading.source_a_mm} mm, NASA POWER: ${reading.source_b_mm} mm, settled: ${reading.settled_mm} mm.`,
      });
      setStatus("Live weather fetched from Open-Meteo and NASA POWER.");
    } catch (e) {
      setStatus(`Weather check failed: ${errMsg(e)}`);
    } finally {
      setBusy("");
    }
  }

  async function simulateDrought() {
    setBusy("Submitting demo drought check...");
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
        throw new Error((data as { detail?: string }).detail || "Weather service error");
      }
      const settled = data as SettleResponse;
      setWeather(settled.reading);
      setReceipt({
        label: "Drought simulation submitted",
        txHash: settled.tx_hash || undefined,
        payloadHash: settled.reading.payload_hash_hex,
        details: `Settled rainfall: ${settled.reading.settled_mm} mm. Rain trigger: ${thresholdMm} mm.`,
      });
      if (settled.tx_hash) {
        setPolicies((prev) =>
          prev.map((p) => (p.id === String(policyId) ? { ...p, status: "Paid out", txHash: settled.tx_hash || p.txHash } : p)),
        );
      }
      setStatus(
        settled.tx_hash
          ? `Drought simulation sent. Transaction: ${settled.tx_hash}`
          : "Drought simulation processed. No on-chain transaction was returned.",
      );
      await refreshPoolBalance();
    } catch (e) {
      setStatus(`Drought simulation failed: ${errMsg(e)}`);
    } finally {
      setBusy("");
    }
  }

  const maxBar = Math.max(
    30,
    weather?.source_a_mm ?? 0,
    weather?.source_b_mm ?? 0,
    Number(thresholdMm) || 0,
    weather?.settled_mm ?? 0,
  );

  function barWidth(value: number) {
    return `${Math.max(4, Math.round((value / maxBar) * 100))}%`;
  }

  return (
    <main className="min-h-screen bg-[#F8F8F7] text-[#0F0F0F]">
      <div className="mx-auto max-w-7xl px-6 py-8">
        <header className="mb-10 flex flex-col gap-4 rounded-2xl border border-[#1C2A3D] bg-[#0E1425] px-6 py-5 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <DryTriggerLogo
              variant="lockup"
              size={44}
              showNetworkTag
              networkLabel={NETWORK_PASSPHRASE.includes("Test") ? "Stellar Testnet" : "Stellar Mainnet"}
            />
          </div>
          <div className="flex items-center gap-3">
            {address && (
              <span className="hidden rounded-full border border-[#2A3A52] bg-[#111B2B] px-3 py-2 font-mono text-xs text-[#C7D2E0] md:inline-block">
                {shortAddr(address)}
              </span>
            )}
            <button
              onClick={connectWallet}
              className="rounded-lg bg-[#FDDA24] px-4 py-2.5 text-sm font-semibold text-[#0F0F0F] hover:bg-[#F2CD00] disabled:opacity-60"
              disabled={!!busy}
            >
              {address ? "Wallet connected" : "Connect wallet"}
            </button>
          </div>
        </header>

        <section className="mb-10 max-w-4xl">
          <p className="mb-3 text-sm font-medium uppercase tracking-[0.14em] text-[#525252]">
            Automatic protection for small farms
          </p>
          <h2 className="text-4xl font-semibold tracking-[-0.02em] text-[#0F0F0F] md:text-5xl">
            Automatic drought protection for small farms.
          </h2>
          <p className="mt-4 max-w-3xl text-lg leading-8 text-[#525252]">
            Two public weather sources confirm rainfall. If rain drops below the limit, payout goes straight to the farmer on Stellar.
          </p>
        </section>

        <section className="mb-10 grid gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-[#E5E5E0] bg-white p-5">
            <div className="text-sm text-[#525252]">Total pool</div>
            <div className="mt-2 text-3xl font-semibold tracking-[-0.02em]">{poolBalance}</div>
            <div className="mt-2 text-xs text-[#525252]">Funds available in the contract vault.</div>
          </div>
          <div className="rounded-xl border border-[#E5E5E0] bg-white p-5">
            <div className="text-sm text-[#525252]">Reserved for policies</div>
            <div className="mt-2 text-3xl font-semibold tracking-[-0.02em]">
              {policies.length > 0 ? `${stroopsToXlm(reservedStroops)} XLM` : "-"}
            </div>
            <div className="mt-2 text-xs text-[#525252]">Estimated from policies created in this session.</div>
          </div>
          <div className="rounded-xl border border-[#E5E5E0] bg-white p-5">
            <div className="text-sm text-[#525252]">Available to insure</div>
            <div className="mt-2 text-3xl font-semibold tracking-[-0.02em]">
              {policies.length > 0 ? availableXlm : poolBalance}
            </div>
            <div className="mt-2 text-xs text-[#525252]">Pool balance minus reserved payouts.</div>
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
          <section className="rounded-xl border border-[#E5E5E0] bg-white p-6">
            <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <h3 className="text-xl font-semibold tracking-[-0.02em]">Active policies</h3>
                <p className="mt-1 text-sm text-[#525252]">Create a policy and track its status.</p>
              </div>
              <div className="flex gap-3">
                <button
                  onClick={refreshPoolBalance}
                  className="rounded-lg border border-[#D4D4D0] bg-white px-4 py-2 text-sm font-medium text-[#0F0F0F] hover:bg-[#F8F8F7] disabled:opacity-60"
                  disabled={!!busy}
                >
                  Refresh pool
                </button>
                <a
                  href="#create-policy"
                  className="rounded-lg bg-[#FDDA24] px-4 py-2 text-sm font-semibold text-[#0F0F0F] hover:bg-[#F2CD00]"
                >
                  Create policy
                </a>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E5E5E0] text-[#525252]">
                    <th className="py-3 pr-4 font-medium">Location</th>
                    <th className="py-3 pr-4 font-medium">Rain trigger</th>
                    <th className="py-3 pr-4 font-medium">Payout</th>
                    <th className="py-3 pr-4 font-medium">Status</th>
                    <th className="py-3 font-medium">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {policies.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-[#525252]">
                        No policies in this session yet. Create one to get started.
                      </td>
                    </tr>
                  ) : (
                    policies.map((p) => (
                      <tr key={p.id} className="border-b border-[#F0F0EC]">
                        <td className="py-4 pr-4 font-medium text-[#0F0F0F]">{p.location}</td>
                        <td className="py-4 pr-4 text-[#525252]">Below {p.thresholdMm} mm</td>
                        <td className="py-4 pr-4 font-mono text-[#0F0F0F]">{p.payoutXlm} XLM</td>
                        <td className="py-4 pr-4">
                          <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium ${statusStyle(p.status)}`}>
                            {p.status}
                          </span>
                        </td>
                        <td className="py-4">
                          <button
                            onClick={() => setPolicyId(p.id)}
                            className="text-sm font-medium text-[#0F0F0F] underline decoration-[#D4D4D0] underline-offset-4 hover:decoration-[#0F0F0F]"
                          >
                            View details
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="mt-8 border-t border-[#E5E5E0] pt-6">
              <h4 id="create-policy" className="text-base font-semibold tracking-[-0.02em]">Create policy</h4>
              <p className="mt-1 text-sm text-[#525252]">Set the location, rain limit, and payout amount.</p>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <label className="grid gap-1.5 text-sm">
                  <span className="text-[#525252]">Location preset</span>
                  <select
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    className="rounded-lg border border-[#D4D4D0] bg-white px-3 py-2.5 text-[#0F0F0F] outline-none focus:border-[#0F0F0F]"
                  >
                    {PRESETS.map((p) => (
                      <option key={p.name} value={p.name}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1.5 text-sm">
                  <span className="text-[#525252]">Rain trigger (mm)</span>
                  <input
                    value={thresholdMm}
                    onChange={(e) => setThresholdMm(e.target.value)}
                    className="rounded-lg border border-[#D4D4D0] bg-white px-3 py-2.5 text-[#0F0F0F] outline-none focus:border-[#0F0F0F]"
                    type="number"
                    min="0"
                  />
                </label>
                <label className="grid gap-1.5 text-sm">
                  <span className="text-[#525252]">Payout (XLM)</span>
                  <input
                    value={payoutXlm}
                    onChange={(e) => setPayoutXlm(e.target.value)}
                    className="rounded-lg border border-[#D4D4D0] bg-white px-3 py-2.5 text-[#0F0F0F] outline-none focus:border-[#0F0F0F]"
                    type="number"
                    min="0"
                    step="0.1"
                  />
                </label>
                <label className="grid gap-1.5 text-sm">
                  <span className="text-[#525252]">Allowed source gap (mm)</span>
                  <input
                    value={divergenceMm}
                    onChange={(e) => setDivergenceMm(e.target.value)}
                    className="rounded-lg border border-[#D4D4D0] bg-white px-3 py-2.5 text-[#0F0F0F] outline-none focus:border-[#0F0F0F]"
                    type="number"
                    min="0"
                  />
                </label>
                <label className="grid gap-1.5 text-sm">
                  <span className="text-[#525252]">Policy duration (hours)</span>
                  <input
                    value={durationHours}
                    onChange={(e) => setDurationHours(e.target.value)}
                    className="rounded-lg border border-[#D4D4D0] bg-white px-3 py-2.5 text-[#0F0F0F] outline-none focus:border-[#0F0F0F]"
                    type="number"
                    min="1"
                  />
                </label>
                <div className="flex items-end">
                  <button
                    onClick={createPolicy}
                    disabled={!!busy || !address}
                    className="w-full rounded-lg bg-[#FDDA24] px-4 py-2.5 text-sm font-semibold text-[#0F0F0F] hover:bg-[#F2CD00] disabled:opacity-60"
                  >
                    Create policy
                  </button>
                </div>
              </div>
              <p className="mt-3 text-xs text-[#525252]">
                The connected wallet is used as the farmer address on Stellar Testnet.
              </p>
            </div>
          </section>
          <section className="rounded-xl border border-[#E5E5E0] bg-white p-6">
            <h3 className="text-xl font-semibold tracking-[-0.02em]">Policy check</h3>
            <p className="mt-1 text-sm text-[#525252]">
              Check rainfall for the selected location and policy.
            </p>

            <div className="mt-5 grid gap-4">
              <label className="grid gap-1.5 text-sm">
                <span className="text-[#525252]">Policy ID</span>
                <input
                  value={policyId}
                  onChange={(e) => setPolicyId(e.target.value)}
                  className="rounded-lg border border-[#D4D4D0] bg-white px-3 py-2.5 font-mono text-sm text-[#0F0F0F] outline-none focus:border-[#0F0F0F]"
                  type="number"
                  min="1"
                />
              </label>

              <div className="rounded-lg border border-[#E5E5E0] bg-[#F8F8F7] p-4">
                <div className="text-sm font-medium text-[#0F0F0F]">Selected location</div>
                <div className="mt-1 text-sm text-[#525252]">
                  {preset.name} ({preset.lat}, {preset.lon})
                </div>
                <div className="mt-1 text-sm text-[#525252]">Rain trigger: below {thresholdMm} mm</div>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row">
                <button
                  onClick={checkLiveWeather}
                  disabled={!!busy}
                  className="rounded-lg border border-[#D4D4D0] bg-white px-4 py-2.5 text-sm font-medium text-[#0F0F0F] hover:bg-[#F8F8F7] disabled:opacity-60"
                >
                  Check live weather
                </button>
                <button
                  onClick={simulateDrought}
                  disabled={!!busy}
                  className="rounded-lg bg-[#FDDA24] px-4 py-2.5 text-sm font-semibold text-[#0F0F0F] hover:bg-[#F2CD00] disabled:opacity-60"
                >
                  Simulate drought (demo)
                </button>
              </div>
              <div className="rounded-lg border border-[#FCD34D] bg-[#FFFBEB] px-3 py-2 text-xs text-[#92400E]">
                Simulated weather input for testing. Real payout on Stellar Testnet.
              </div>

              <div className="rounded-lg border border-[#E5E5E0] p-4">
                <div className="mb-3 flex items-center justify-between">
                  <div className="text-sm font-medium text-[#0F0F0F]">Rainfall comparison</div>
                  <div className="text-xs text-[#525252]">Lower values mean drier conditions</div>
                </div>
                {weather ? (
                  <div className="space-y-3">
                    <div>
                      <div className="mb-1 flex justify-between text-xs text-[#525252]">
                        <span>Open-Meteo</span><span className="font-mono">{weather.source_a_mm} mm</span>
                      </div>
                      <div className="h-2 rounded-full bg-[#F0F0EC]">
                        <div className="h-2 rounded-full bg-[#0F0F0F]" style={{ width: barWidth(weather.source_a_mm) }} />
                      </div>
                    </div>
                    <div>
                      <div className="mb-1 flex justify-between text-xs text-[#525252]">
                        <span>NASA POWER</span><span className="font-mono">{weather.source_b_mm} mm</span>
                      </div>
                      <div className="h-2 rounded-full bg-[#F0F0EC]">
                        <div className="h-2 rounded-full bg-[#737373]" style={{ width: barWidth(weather.source_b_mm) }} />
                      </div>
                    </div>
                    <div>
                      <div className="mb-1 flex justify-between text-xs text-[#525252]">
                        <span>Payout trigger</span><span className="font-mono">{thresholdMm} mm</span>
                      </div>
                      <div className="h-2 rounded-full bg-[#F0F0EC]">
                        <div className="h-2 rounded-full bg-[#FDDA24]" style={{ width: barWidth(Number(thresholdMm) || 0) }} />
                      </div>
                    </div>
                    <div className="rounded-md bg-[#F8F8F7] px-3 py-2 text-sm text-[#0F0F0F]">
                      Settled rainfall: <span className="font-mono font-medium">{weather.settled_mm} mm</span>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-[#525252]">No weather check yet. Use "Check live weather" to load real data.</p>
                )}
              </div>

              <div className="rounded-lg border border-[#E5E5E0] bg-[#F8F8F7] p-4">
                <div className="text-sm font-medium text-[#0F0F0F]">Status</div>
                <p className="mt-2 text-sm text-[#525252]">{busy || status || "Ready."}</p>
                {receipt && (
                  <div className="mt-3 space-y-1 text-sm">
                    <div className="font-medium text-[#0F0F0F]">{receipt.label}</div>
                    {receipt.details && <div className="text-[#525252]">{receipt.details}</div>}
                    {receipt.txHash && (
                      <a
                        className="inline-block font-medium text-[#0F0F0F] underline decoration-[#D4D4D0] underline-offset-4 hover:decoration-[#0F0F0F]"
                        href={`${EXPLORER_BASE}/tx/${receipt.txHash}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        View transaction on Stellar Expert
                      </a>
                    )}
                  </div>
                )}
              </div>

              <details className="rounded-lg border border-[#E5E5E0] bg-white p-4">
                <summary className="cursor-pointer text-sm font-medium text-[#0F0F0F]">
                  View verification details
                </summary>
                <div className="mt-4 space-y-3 text-sm">
                  <div>
                    <div className="text-[#525252]">Contract ID</div>
                    <div className="mt-1 break-all font-mono text-xs text-[#0F0F0F]">{CONTRACT_ID || "Not configured"}</div>
                  </div>
                  <div>
                    <div className="text-[#525252]">Data receipt (SHA-256)</div>
                    <div className="mt-1 break-all font-mono text-xs text-[#0F0F0F]">
                      {weather?.payload_hash_hex || receipt?.payloadHash || "Not available"}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#525252]">Coordinates</div>
                    <div className="mt-1 font-mono text-xs text-[#0F0F0F]">
                      {preset.lat}, {preset.lon}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#525252]">Last updated</div>
                    <div className="mt-1 font-mono text-xs text-[#0F0F0F]">
                      {weather ? formatDate(weather.observed_at_ms) : "Not available"}
                    </div>
                  </div>
                </div>
              </details>
            </div>
          </section>
        </div>

        <footer className="mt-10 flex flex-col gap-4 border-t border-[#E5E5E0] pt-6 text-sm text-[#525252] md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <DryTriggerLogo variant="mark" size={28} className="mr-1" />
            <span>DryTrigger on {NETWORK_PASSPHRASE.includes("Test") ? "Stellar Testnet" : "Stellar Mainnet"}</span>
            {CONTRACT_ID && (
              <a
                className="font-mono text-xs text-[#0F0F0F] underline decoration-[#D4D4D0] underline-offset-4 hover:decoration-[#0F0F0F]"
                href={`${EXPLORER_BASE}/contract/${CONTRACT_ID}`}
                target="_blank"
                rel="noreferrer"
              >
                Contract: {CONTRACT_ID.slice(0, 8)}...{CONTRACT_ID.slice(-8)}
              </a>
            )}
          </div>
          <div>
            Built by Josias Batista for Stellar Hacks: Full Orbit.
          </div>
        </footer>
      </div>
    </main>
  );
}
