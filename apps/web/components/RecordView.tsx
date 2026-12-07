"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useConnection, usePublicClient } from "wagmi";
import RequireWallet from "@/components/RequireWallet";
import { loadRecord } from "@/lib/chain";
import { FACTORY_ADDRESS } from "@/lib/contracts";
import { shortAddress } from "@/lib/feed";

export default function RecordView() {
  return (
    <RequireWallet>
      <Inner />
    </RequireWallet>
  );
}

function Inner() {
  const { address } = useConnection();
  const client = usePublicClient();
  const rec = useQuery({
    queryKey: ["record", address],
    queryFn: () => loadRecord(client!, FACTORY_ADDRESS, address!),
    enabled: !!client && !!address,
    refetchInterval: 10_000,
  });

  if (rec.isLoading) return <p>Loading your record...</p>;
  if (!rec.data) {
    return <div className="card narrow"><h2>We could not read your record</h2><p>Try again in a moment.</p></div>;
  }
  const { onTime, defaults, circles } = rec.data;

  return (
    <div className="narrow">
      <div className="card">
        <h2>My record</h2>
        <div className="row"><span>On-time payments</span><b>{onTime}</b></div>
        <div className="row"><span>Missed payments</span><b>{defaults}</b></div>
        <div className="row"><span>Circles joined</span><b>{circles.length}</b></div>
        {circles.length === 0 && <p>Nothing here yet. Join a circle and your payments will build your record.</p>}
      </div>
      {circles.length > 0 && (
        <div className="card">
          <h2>By circle</h2>
          {circles.map((r) => (
            <div className="row" key={r.circle}>
              <Link href={`/circle/${r.circle}`}>Circle {shortAddress(r.circle)}</Link>
              <span>{r.onTime} paid, {r.defaults} missed</span>
            </div>
          ))}
        </div>
      )}
      <Link className="btn" href="/share">Share my record</Link>
    </div>
  );
}
