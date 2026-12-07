"use client";
import Link from "next/link";
import { useConnection } from "wagmi";
import { useMounted } from "@/lib/useMounted";

export default function RequireWallet({ children }: { children: React.ReactNode }) {
  const { isConnected, status } = useConnection();
  const mounted = useMounted();
  if (!mounted || status === "reconnecting" || status === "connecting") return <p>Loading...</p>;
  if (!isConnected) {
    return (
      <div className="card narrow">
        <h2>Sign in first</h2>
        <p>You need to be signed in to use a circle.</p>
        <Link className="btn" href="/">Continue with Face ID</Link>
      </div>
    );
  }
  return <>{children}</>;
}
