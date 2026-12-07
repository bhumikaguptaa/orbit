"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { type Address, toHex } from "viem";
import { useConnection, usePublicClient, useReadContract } from "wagmi";
import TxNote from "@/components/TxNote";
import { proofVerifierAbi } from "@/lib/abi/ProofVerifier";
import { orbitCircleFactoryAbi } from "@/lib/abi/OrbitCircleFactory";
import { recordRegistryAbi } from "@/lib/abi/RecordRegistry";
import { FACTORY_ADDRESS } from "@/lib/contracts";
import { encodeProof, idFor, leafFor, randomSalt, rootOf } from "@/lib/privateProof";
import { PROOF_LEVELS, parseMin } from "@/lib/proof";
import { useSend } from "@/lib/useSend";

// The salt is the member's secret. It stays in this browser and is never sent anywhere.
const saltKey = (a: Address) => `orbit-record-salt:${a.toLowerCase()}`;
const readSalt = (a: Address) => {
  const text = window.localStorage.getItem(saltKey(a));
  return text ? BigInt(text) : null;
};

const STAGES = ["Reading your record", "Building the proof (about 10 to 60 seconds)", "Checking it with the verifier contract"];
const word = (v: bigint) => toHex(v, { size: 32 });

export default function PrivateShare({ verifier }: { verifier: Address }) {
  const { address } = useConnection();
  const client = usePublicClient();
  const params = useSearchParams();
  const { state, send, busy } = useSend();
  const [min, setMin] = useState(() => (params.get("min") ? parseMin(params.get("min")) : 1));
  const [code, setCode] = useState(() => (params.get("code") ?? "").replace(/\D/g, "").slice(0, 12));
  const [stage, setStage] = useState<number | null>(null);
  const [link, setLink] = useState<{ url: string; min: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  const registry = useReadContract({ address: FACTORY_ADDRESS, abi: orbitCircleFactoryAbi, functionName: "registry" }).data;
  const info = useQuery({
    queryKey: ["registry", registry, address],
    enabled: !!client && !!registry && !!address,
    refetchInterval: 10_000,
    queryFn: async () => {
      const at = { address: registry!, abi: recordRegistryAbi } as const;
      const [mine, count, lastChanged] = await Promise.all([
        client!.readContract({ ...at, functionName: "members", args: [address!] }),
        client!.readContract({ ...at, functionName: "leafCount" }),
        client!.readContract({ ...at, functionName: "lastChanged" }),
      ]);
      const others = await Promise.all(
        Array.from({ length: Number(count) }, async (_, i) => {
          const who = await client!.readContract({ ...at, functionName: "memberAt", args: [BigInt(i)] });
          const [, , onTime, missed] = await client!.readContract({ ...at, functionName: "members", args: [who] });
          return { onTime, missed };
        }),
      );
      const [id, index, onTime, missed] = mine;
      return { id, index, onTime, missed, others, lastWasMe: lastChanged === address };
    },
  });

  async function turnOn() {
    const salt = readSalt(address!) ?? randomSalt();
    window.localStorage.setItem(saltKey(address!), salt.toString()); // save before sending
    await send({ address: registry!, abi: recordRegistryAbi, functionName: "register", args: [idFor(salt)] });
    await info.refetch();
  }

  async function make() {
    setError("");
    setLink(null);
    setCopied(false);
    try {
      setStage(0);
      const salt = readSalt(address!)!;
      const blockNumber = await client!.getBlockNumber();
      const at = { address: registry!, abi: recordRegistryAbi, blockNumber } as const;
      const [, index, onTime] = await client!.readContract({ ...at, functionName: "members", args: [address!] });
      const path = await client!.readContract({ ...at, functionName: "pathFor", args: [index] });
      const root = await client!.readContract({ ...at, functionName: "root" });
      if (rootOf(leafFor(salt, onTime), Number(index), path) !== root) throw new Error("record mismatch");

      setStage(1);
      const challenge = BigInt(code || 0);
      const { buildProof } = await import("@/lib/prover");
      const proof = await buildProof({
        salt: salt.toString(),
        on_time: String(onTime),
        missed: "0",
        index: index.toString(),
        path: path.map(String),
        root: root.toString(),
        min_on_time: String(min),
        challenge: challenge.toString(),
      });

      setStage(2);
      const ok = await client!.readContract({
        address: verifier,
        abi: proofVerifierAbi,
        functionName: "verify",
        args: [toHex(proof), [word(root), word(BigInt(min)), word(challenge)]],
      });
      if (!ok) throw new Error("verifier said no");
      setLink({ url: `${window.location.origin}/verify#proof=${encodeProof({ root, min, challenge, proof })}`, min });
    } catch (e) {
      console.warn(e);
      setError("We could not build the proof. Nothing was shared. Try again in a moment.");
    } finally {
      setStage(null);
    }
  }

  const d = info.data;
  const salt = d && d.id !== 0n ? readSalt(address!) : null;
  const haveSecret = !!salt && idFor(salt) === d!.id;
  const eligible = !!d && d.missed === 0 && d.onTime >= min;
  const hiddenAmong = d ? d.others.filter((o) => o.missed === 0 && o.onTime >= min).length : 0;

  return (
    <div className="narrow">
      <div className="card">
        <h2>Private proof</h2>
        <p>Show a landlord or lender that you pay on time without showing who you are on the network.</p>
        <h3>They will see</h3>
        <p>&quot;At least {min} on-time {min === 1 ? "payment" : "payments"} and none missed&quot;, and your request code if you add one.</p>
        <h3>They will not see</h3>
        <p>Your wallet address, your circles, other members, amounts, or your exact number of payments.</p>
      </div>

      <div className="card">
        {!d && <p>Checking your record...</p>}
        {d && d.id === 0n && (
          <>
            <h2>Turn on private proofs</h2>
            <p>One transaction, once. A secret is created and kept only in this browser. If you clear this browser&apos;s data, this wallet can no longer make proofs.</p>
            <button disabled={busy} onClick={turnOn}>Turn on</button>
            <TxNote state={state} />
          </>
        )}
        {d && d.id !== 0n && !haveSecret && (
          <p role="alert">This browser does not hold the secret for this wallet. Make the proof in the browser where you turned private proofs on.</p>
        )}
        {d && haveSecret && (
          <>
            <h2>Choose what to prove</h2>
            <p>Your record: {d.onTime} on time, {d.missed} missed.</p>
            <label htmlFor="level">At least this many on-time payments</label>
            <select id="level" value={min} onChange={(e) => setMin(Number(e.target.value))}>
              {[...new Set([...PROOF_LEVELS, min])].sort((a, b) => a - b).map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
            <label htmlFor="code">Request code from the person asking (optional)</label>
            <input id="code" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 12))} />
            {!eligible && (
              <p className="field-error">{d.missed > 0 ? "A record with a missed payment cannot be proven clean." : `You need ${min} on-time payments; you have ${d.onTime}.`}</p>
            )}
            {eligible && (
              <p className="note" style={{ textAlign: "left" }}>
                You are hidden among {hiddenAmong} registered {hiddenAmong === 1 ? "wallet that qualifies: with only one, they can work out it is you" : "wallets that qualify"}.
                {d.lastWasMe && hiddenAmong > 1 && " The latest registry change was yours, so someone technical could guess it is you. This fades once someone else pays or registers."}
              </p>
            )}
            <button disabled={!eligible || stage !== null} onClick={make}>
              {stage === null ? "Make private proof" : "Working..."}
            </button>
            {stage !== null && (
              <ol role="status">
                {STAGES.map((s, i) => (
                  <li key={s}>{i < stage ? "✓ " : i === stage ? "⏳ " : ""}{s}</li>
                ))}
              </ol>
            )}
            {error && <p role="alert" className="field-error">{error}</p>}
            {link && (
              <>
                <p role="status">✓ Proof ready: at least {link.min} on-time {link.min === 1 ? "payment" : "payments"} and none missed.</p>
                <button onClick={async () => { await navigator.clipboard.writeText(link.url); setCopied(true); }}>
                  {copied ? "Link copied" : "Copy proof link"}
                </button>
                <p className="note"><a href={link.url} target="_blank" rel="noreferrer">Preview what they will see</a></p>
              </>
            )}
          </>
        )}
        <p className="note"><Link href="/record">Back to my record</Link></p>
      </div>
    </div>
  );
}
