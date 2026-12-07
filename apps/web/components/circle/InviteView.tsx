"use client";
import Link from "next/link";
import { useState } from "react";

export default function InviteView({ address }: { address: string }) {
  const [copied, setCopied] = useState(false);
  const link = typeof window === "undefined" ? "" : `${window.location.origin}/circle/${address}`;

  return (
    <div className="narrow">
      <div className="card">
        <h2>Invite your members</h2>
        <p>Send this link to the people joining. Each person signs in and joins from it. Positions are given in the order people join.</p>
        <p style={{ wordBreak: "break-all" }}><b>{link || `/circle/${address}`}</b></p>
        <button
          onClick={async () => {
            await navigator.clipboard.writeText(link);
            setCopied(true);
          }}
        >
          {copied ? "Copied" : "Copy link"}
        </button>
      </div>
      <Link className="btn" href={`/circle/${address}`}>Go to the circle</Link>
    </div>
  );
}
