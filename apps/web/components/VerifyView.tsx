"use client";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { isAddress } from "viem";
import { usePublicClient } from "wagmi";
import { loadRecord } from "@/lib/chain";
import { FACTORY_ADDRESS } from "@/lib/contracts";
import { meetsProof, parseMin } from "@/lib/proof";

/** For the person checking a record (a landlord). No sign-in needed. */
export default function VerifyView() {
  const params = useSearchParams();
  const a = params.get("a") ?? "";
  const min = parseMin(params.get("min"));
  const client = usePublicClient();
  const valid = isAddress(a);
  const rec = useQuery({
    queryKey: ["verify", a],
    queryFn: () => loadRecord(client!, FACTORY_ADDRESS, a as `0x${string}`),
    enabled: !!client && valid,
  });

  return (
    <div className="card narrow">
      <h2>Payment record check</h2>
      {!valid && <p role="alert">This link is not valid. Ask for a new one.</p>}
      {valid && rec.isLoading && <p>Checking the record on the test network...</p>}
      {valid && rec.isError && <p role="alert">We could not read the record. Try again in a moment.</p>}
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
