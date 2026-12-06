"use client";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { subscribe, readCircleRaw, type Circle } from "@/lib/circle";

export default function Invite() {
  const raw = useSyncExternalStore(subscribe, readCircleRaw, () => null);
  const circle: Circle | null = raw ? JSON.parse(raw) : null;

  if (!circle) {
    return (
      <div className="card">
        <h2>No circle yet</h2>
        <Link className="btn" href="/circle/create">Create a circle</Link>
      </div>
    );
  }

  return (
    <>
      <div className="card">
        <h2>Invite your members</h2>
        <p>Share this code with the {circle.members - 1} other people in {circle.name}.</p>
        <p aria-label="Invite code"><b style={{ fontSize: 28, letterSpacing: 4 }}>{circle.code}</b></p>
        <button onClick={() => navigator.clipboard.writeText(circle.code)}>Copy code</button>
        <p className="note">Demo: any code works on the join screen.</p>
      </div>
      <Link className="btn" href="/dashboard">Go to my circle</Link>
    </>
  );
}
