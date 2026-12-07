"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useConnect, useConnection } from "wagmi";
import { TEST_WALLET_ID } from "@/lib/testWallet";
import { nickname } from "@/lib/names";
import { useMounted } from "@/lib/useMounted";

export default function SignIn() {
  const router = useRouter();
  const { isConnected: connected, address } = useConnection();
  const mounted = useMounted();
  const isConnected = mounted && connected;
  const { connectors, mutate: connect, reset, isPending, error } = useConnect();
  const [slow, setSlow] = useState(false);
  const [noWallet, setNoWallet] = useState(false);

  // If the wallet popup never shows up, tell the person what to try.
  useEffect(() => {
    if (!isPending) return;
    const t = setTimeout(() => setSlow(true), 8000);
    return () => {
      clearTimeout(t);
      setSlow(false);
    };
  }, [isPending]);

  function signIn(id?: string) {
    setNoWallet(false);
    const connector = id ? connectors.find((c) => c.id === id) : connectors.find((c) => c.id !== TEST_WALLET_ID);
    if (!connector) {
      setNoWallet(true);
      return;
    }
    connect({ connector }, { onSuccess: () => router.push("/circle") });
  }

  // One state at a time: signed in, or not.
  if (isConnected && address) {
    return (
      <>
        <p role="status"><b>You are signed in as {nickname(address)}.</b></p>
        <button onClick={() => router.push("/circle")}>Continue to my circles</button>
      </>
    );
  }

  return (
    <>
      <button onClick={() => signIn()} disabled={isPending}>
        {isPending ? "Waiting for Face ID..." : "Continue with Face ID"}
      </button>
      {isPending ? (
        <button className="secondary" onClick={() => reset()}>Cancel and start over</button>
      ) : (
        <button className="secondary" onClick={() => signIn(TEST_WALLET_ID)}>Use a test wallet (testnet only)</button>
      )}
      <p className="note">Face ID sign-in may not work on the test network yet. The test wallet always does.</p>
      {isPending && slow && (
        <p role="status" className="note">
          No wallet window? Your browser may have blocked the popup. Allow popups for this site, press Cancel, and try again.
        </p>
      )}
      {noWallet && <p role="alert" className="note">The wallet is still loading. Wait a second and try again, or reload the page.</p>}
      {error && <p role="alert" className="note">Sign-in did not finish. Nothing was charged. Try again.</p>}
    </>
  );
}
