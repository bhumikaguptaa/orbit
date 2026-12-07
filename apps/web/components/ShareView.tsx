"use client";
import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useConnection, usePublicClient } from "wagmi";
import RequireWallet from "@/components/RequireWallet";
import { loadRecord } from "@/lib/chain";
import PrivateShare from "@/components/PrivateShare";
import { FACTORY_ADDRESS, VERIFIER_ADDRESS } from "@/lib/contracts";
import { PROOF_LEVELS, meetsProof } from "@/lib/proof";

export default function ShareView() {
  return (
    <RequireWallet>
      {VERIFIER_ADDRESS ? <PrivateShare verifier={VERIFIER_ADDRESS} /> : <PublicShare />}
    </RequireWallet>
  );
}

/** Used until the private-proof contracts are deployed. */
function PublicShare() {
  const { address } = useConnection();
  const client = usePublicClient();
  const [copied, setCopied] = useState<number | null>(null);
  const rec = useQuery({
    queryKey: ["record", address],
    queryFn: () => loadRecord(client!, FACTORY_ADDRESS, address!),
    enabled: !!client && !!address,
  });

  const link = (n: number) => `${window.location.origin}/verify?a=${address}&min=${n}`;

  return (
    <div className="narrow">
      <div className="card">
        <h2>Share my payment record</h2>
        <p>Show a landlord or lender that you pay on time. They see a yes or no, plus how many on-time payments they asked for.</p>
        <h3>What they see</h3>
        <p>&quot;N or more on-time payments, 0 missed.&quot; They do not see circle names, other members or amounts.</p>
        <p className="note" style={{ textAlign: "left" }}>
          Honest limit: the link contains your wallet address, and the record is public on the test network. Private zero-knowledge proofs are built but not yet deployed to the test network.
        </p>
      </div>
      <div className="card">
        <h2>Choose what to prove</h2>
        {rec.isLoading && <p>Checking your record...</p>}
        {rec.data && PROOF_LEVELS.map((n) => {
          const ok = meetsProof(rec.data.onTime, rec.data.defaults, n);
          return (
            <div key={n}>
              <button
                className={ok ? undefined : "secondary"}
                disabled={!ok}
                onClick={async () => { await navigator.clipboard.writeText(link(n)); setCopied(n); }}
              >
                {ok ? (copied === n ? "Link copied" : `Copy link: ${n}+ on-time payments`) : `${n}+ on-time payments (you have ${rec.data.onTime}${rec.data.defaults > 0 ? " and a missed payment" : ""})`}
              </button>
              {ok && <p className="note"><Link href={`/verify?a=${address}&min=${n}`}>Preview what they will see</Link></p>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
