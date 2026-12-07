"use client";
import { useRouter } from "next/navigation";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { useAccount, useAccountEffect, useConnect } from "wagmi";
import { TEST_WALLET_ID } from "@/lib/testWallet";
import { nickname } from "@/lib/names";
import { useMounted } from "@/lib/useMounted";

export default function SignIn() {
  const router = useRouter();
  const { isConnected: connected, address } = useAccount();
  const mounted = useMounted();
  const isConnected = mounted && connected;
  const { openConnectModal } = useConnectModal();
  const { connectors, connect, isPending, error } = useConnect();

  // Move on after a fresh sign-in, not when a saved session is restored.
  useAccountEffect({
    onConnect: ({ isReconnected }) => {
      if (!isReconnected) router.push("/circle");
    },
  });

  function signInWithTestWallet() {
    const connector = connectors.find((c) => c.id === TEST_WALLET_ID);
    if (connector) connect({ connector });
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
      <button onClick={openConnectModal} disabled={!openConnectModal || isPending}>Connect wallet</button>
      <button className="secondary" onClick={signInWithTestWallet} disabled={isPending}>Use a test wallet (testnet only)</button>
      {error && <p role="alert" className="note">Sign-in did not finish. Nothing was charged. Try again.</p>}
    </>
  );
}
