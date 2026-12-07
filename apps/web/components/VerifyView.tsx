"use client";
import { useSearchParams } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { type Address, BaseError, ContractFunctionRevertedError, isAddress, toHex } from "viem";
import { usePublicClient } from "wagmi";
import { proofVerifierAbi } from "@/lib/abi/ProofVerifier";
import { orbitCircleFactoryAbi } from "@/lib/abi/OrbitCircleFactory";
import { recordRegistryAbi } from "@/lib/abi/RecordRegistry";
import { loadRecord } from "@/lib/chain";
import { FACTORY_ADDRESS, VERIFIER_ADDRESS } from "@/lib/contracts";
import { decodeProof } from "@/lib/privateProof";
import { PROOF_LEVELS, meetsProof, parseMin } from "@/lib/proof";

const REQUESTS = "orbit-requests"; // request codes made in this browser

function useHash() {
  return useSyncExternalStore(
    (changed) => {
      window.addEventListener("hashchange", changed);
      return () => window.removeEventListener("hashchange", changed);
    },
    () => window.location.hash,
    () => "",
  );
}

const myCodes = (): string[] => {
  try {
    return JSON.parse(window.localStorage.getItem(REQUESTS) ?? "[]");
  } catch {
    return [];
  }
};

/** For the person checking a record (a landlord). No wallet or sign-in needed. */
export default function VerifyView() {
  const params = useSearchParams();
  const hash = useHash();
  const address = params.get("a");

  if (VERIFIER_ADDRESS && hash.startsWith("#proof=")) return <PrivateCheck text={hash.slice(7)} verifier={VERIFIER_ADDRESS} />;
  if (!VERIFIER_ADDRESS && address && isAddress(address)) return <PublicCheck address={address} min={parseMin(params.get("min"))} />;
  if (VERIFIER_ADDRESS && !address) return <RequestForm />;
  return (
    <div className="card narrow">
      <h2>Payment record check</h2>
      <p role="alert">This link is not valid. Ask for a new one.</p>
    </div>
  );
}

function PrivateCheck({ text, verifier }: { text: string; verifier: Address }) {
  const client = usePublicClient();
  const shared = decodeProof(text);
  const check = useQuery({
    queryKey: ["proof", text],
    enabled: !!client && !!shared,
    queryFn: async () => {
      const { root, min, challenge, proof } = shared!;
      const registry = await client!.readContract({ address: FACTORY_ADDRESS, abi: orbitCircleFactoryAbi, functionName: "registry" });
      const current = await client!.readContract({ address: registry, abi: recordRegistryAbi, functionName: "isValidRoot", args: [root] });
      try {
        const ok = await client!.readContract({
          address: verifier,
          abi: proofVerifierAbi,
          functionName: "verify",
          args: [toHex(proof), [root, BigInt(min), challenge].map((v) => toHex(v, { size: 32 }))],
        });
        if (!ok) return "invalid" as const;
      } catch (e) {
        // The verifier rejects a bad proof by reverting. Anything else is a network problem.
        if (e instanceof BaseError && e.walk((x) => x instanceof ContractFunctionRevertedError)) return "invalid" as const;
        throw e;
      }
      return current ? ("valid" as const) : ("expired" as const);
    },
  });

  const code = shared && shared.challenge !== 0n ? shared.challenge.toString() : "";

  return (
    <div className="card narrow">
      <h2>Private payment proof</h2>
      {!shared && <p role="alert">This link is damaged. Ask for a new one.</p>}
      {shared && check.isLoading && <p>Checking the proof on the test network...</p>}
      {check.isError && <p role="alert">We could not reach the test network. Reload to try again.</p>}
      {check.data === "valid" && (
        <>
          <h1>✅ At least {shared!.min} on-time {shared!.min === 1 ? "payment" : "payments"} and none missed</h1>
          <p>
            {code
              ? `Request code ${code}. ${myCodes().includes(code) ? "It matches a request made on this device." : "Check that this is the code you gave."}`
              : "No request code: this proof was not made for you in particular, and could have been passed on."}
          </p>
        </>
      )}
      {check.data === "invalid" && <h1>❌ This proof is not valid</h1>}
      {check.data === "expired" && <h1>⌛ This proof is out of date. Ask for a new one</h1>}
      <p>Not shown: wallet address, circles, other members, amounts.</p>
      <p className="note">It proves that a record like this exists, not that the sender is its owner. Unaudited testnet draft.</p>
    </div>
  );
}

function RequestForm() {
  const [min, setMin] = useState(3);
  const [request, setRequest] = useState<{ code: string; url: string } | null>(null);
  const [copied, setCopied] = useState(false);

  function create() {
    const code = String(100_000_000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900_000_000));
    window.localStorage.setItem(REQUESTS, JSON.stringify([...myCodes(), code].slice(-50)));
    setRequest({ code, url: `${window.location.origin}/share?min=${min}&code=${code}` });
    setCopied(false);
  }

  return (
    <div className="card narrow">
      <h2>Ask for a payment proof</h2>
      <p>Send this request to the person you want to check. They send back a proof link. You need no wallet.</p>
      <label htmlFor="need">At least this many on-time payments</label>
      <select id="need" value={min} onChange={(e) => { setMin(Number(e.target.value)); setRequest(null); }}>
        {PROOF_LEVELS.map((n) => (
          <option key={n} value={n}>{n}</option>
        ))}
      </select>
      <button onClick={create}>Make request</button>
      {request && (
        <>
          <p role="status">Request code <b>{request.code}</b></p>
          <button className="secondary" onClick={async () => { await navigator.clipboard.writeText(request.url); setCopied(true); }}>
            {copied ? "Link copied" : "Copy request link"}
          </button>
        </>
      )}
    </div>
  );
}

/** Used until the private-proof contracts are deployed. */
function PublicCheck({ address, min }: { address: Address; min: number }) {
  const client = usePublicClient();
  const rec = useQuery({
    queryKey: ["verify", address],
    queryFn: () => loadRecord(client!, FACTORY_ADDRESS, address),
    enabled: !!client,
  });

  return (
    <div className="card narrow">
      <h2>Payment record check</h2>
      {rec.isLoading && <p>Checking the record on the test network...</p>}
      {rec.isError && <p role="alert">We could not read the record. Try again in a moment.</p>}
      {rec.data && (
        meetsProof(rec.data.onTime, rec.data.defaults, min) ? (
          <h1>✅ {min}+ on-time payments, 0 missed</h1>
        ) : (
          <h1>❌ Does not meet {min}+ on-time payments with 0 missed</h1>
        )
      )}
      <p>Not shown: circle names, co-members, amounts.</p>
      <p className="note">Read from public data on the Base Sepolia test network. Unaudited testnet draft.</p>
    </div>
  );
}
