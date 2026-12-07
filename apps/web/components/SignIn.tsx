"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useConnect, useConnection } from "wagmi";

export default function SignIn() {
  const router = useRouter();
  const { isConnected } = useConnection();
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

  function signIn() {
    setNoWallet(false);
    const connector = connectors[0];
    if (!connector) {
      setNoWallet(true);
      return;
    }
    connect({ connector }, { onSuccess: () => router.push("/circle") });
  }

  if (isConnected) {
    return <button onClick={() => router.push("/circle")}>Continue</button>;
  }

  return (
    <>
      <button onClick={signIn} disabled={isPending}>
        {isPending ? "Waiting for Face ID..." : "Continue with Face ID"}
      </button>
      {isPending && (
        <button className="secondary" onClick={() => reset()}>Cancel and start over</button>
      )}
      {isPending && slow && (
        <p role="status" className="note">
          No wallet window? Your browser may have blocked the popup. Allow popups for this site, press Cancel, and try again.
        </p>
      )}
      {noWallet && (
        <p role="alert" className="note">The wallet is still loading. Wait a second and try again, or reload the page.</p>
      )}
      {error && (
        <p role="alert" className="note">Sign-in did not finish. Nothing was charged. Try again.</p>
      )}
    </>
  );
}
