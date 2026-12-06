"use client";
import { useConnection, useDisconnect } from "wagmi";

export default function WalletBadge() {
  const { address, isConnected } = useConnection();
  const { mutate: disconnect } = useDisconnect();
  if (!isConnected || !address) return null;
  return (
    <p className="note">
      Signed in as {address.slice(0, 6)}…{address.slice(-4)} on Base Sepolia (test network).{" "}
      <button className="secondary" style={{ display: "inline", width: "auto", padding: "4px 10px", fontSize: 13 }} onClick={() => disconnect()}>
        Sign out
      </button>
    </p>
  );
}
