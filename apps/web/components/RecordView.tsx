"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useConnection, usePublicClient } from "wagmi";
import RequireWallet from "@/components/RequireWallet";
import { badgesFor, historyOf, loadEvents, loadRecord, type RecordRow } from "@/lib/chain";
import { EAS_EXPLORER, FACTORY_ADDRESS } from "@/lib/contracts";
import { shortAddress } from "@/lib/feed";
import { historyClient } from "@/lib/wagmi";

export default function RecordView() {
  return (
    <RequireWallet>
      <Inner />
    </RequireWallet>
  );
}

function History({ row }: { row: RecordRow }) {
  const { address } = useConnection();
  const history = useQuery({
    queryKey: ["history", row.circle, address],
    queryFn: async () => historyOf(await loadEvents(historyClient, row.circle, row.createdAt), address!),
    enabled: !!address,
    refetchInterval: 15_000,
  });
  return (
    <>
      <div className="row">
        <Link href={`/circle/${row.circle}`}>Circle {shortAddress(row.circle)}</Link>
        <span>{row.completed ? "completed" : "in progress"}</span>
      </div>
      <p className="note" style={{ textAlign: "left" }}>
        {history.data?.length
          ? history.data.map((h) => `Round ${h.round}: ${h.status}`).join(" · ")
          : `${row.onTime} on time, ${row.late} late, ${row.defaults} missed`}
      </p>
    </>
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
  const { onTime, late, defaults, completed, circles } = rec.data;

  return (
    <div className="narrow">
      <div className="card">
        <h2>My record</h2>
        <div className="row"><span>On-time payments</span><b>{onTime}</b></div>
        <div className="row"><span>Late payments</span><b>{late}</b></div>
        <div className="row"><span>Missed payments</span><b>{defaults}</b></div>
        <div className="row"><span>Circles joined</span><b>{circles.length}</b></div>
        <div className="row"><span>Circles completed</span><b>{completed}</b></div>
        {circles.length === 0 && <p>Nothing here yet. Join a circle and your payments will build your record.</p>}
      </div>
      <div className="card">
        <h2>Badges</h2>
        {badgesFor(rec.data).map((b) => (
          <div className="row" key={b.name} style={{ opacity: b.earned ? 1 : 0.55 }}>
            <span>{b.earned ? "🏅" : "○"} {b.name}</span>
            <span>{b.earned ? "earned" : b.why}</span>
          </div>
        ))}
      </div>
      {circles.length > 0 && (
        <div className="card">
          <h2>Payment history</h2>
          {circles.map((r) => <History key={r.circle} row={r} />)}
          <p className="note">
            Each payment is also written to the Ethereum Attestation Service.{" "}
            <a href={`${EAS_EXPLORER}/address/${address}`} target="_blank" rel="noreferrer">See your attestations</a>
          </p>
        </div>
      )}
      <Link className="btn" href="/share">Share a private proof</Link>
    </div>
  );
}
