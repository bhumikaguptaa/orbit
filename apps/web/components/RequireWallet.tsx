"use client";
import Link from "next/link";
import { useConnection } from "wagmi";

export default function RequireWallet({ children }: { children: React.ReactNode }) {
  const { isConnected } = useConnection();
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
