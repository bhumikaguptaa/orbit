"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useConnection, useDisconnect } from "wagmi";
import { nickname } from "@/lib/names";
import { shortAddress } from "@/lib/feed";
import { useMounted } from "@/lib/useMounted";

export default function AccountMenu() {
  const router = useRouter();
  const { address, isConnected } = useConnection();
  const { mutate: disconnect } = useDisconnect();
  const [copied, setCopied] = useState(false);
  const mounted = useMounted();
  if (!mounted || !isConnected || !address) return null;

  return (
    <details className="account">
      <summary>{nickname(address)}</summary>
      <div className="menu">
        <p className="note" style={{ textAlign: "left", margin: 0 }}>Signed in on the Base Sepolia test network</p>
        <p style={{ margin: "8px 0", wordBreak: "break-all" }}>{shortAddress(address)}</p>
        <button className="secondary" onClick={async () => { await navigator.clipboard.writeText(address); setCopied(true); }}>
          {copied ? "Copied" : "Copy address"}
        </button>
        <button className="secondary" onClick={() => { disconnect(); router.push("/"); }}>Sign out</button>
      </div>
    </details>
  );
}
