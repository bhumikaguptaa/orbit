"use client";
import { useRouter } from "next/navigation";
import { useConnect, useConnection } from "wagmi";

export default function SignIn() {
  const router = useRouter();
  const { isConnected } = useConnection();
  const { connectors, mutate: connect, isPending, error } = useConnect();

  function signIn() {
    const connector = connectors[0];
    if (!connector) return;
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
      {error && (
        <p role="alert" className="note">
          Sign-in did not finish. Nothing was charged. Try again.
        </p>
      )}
    </>
  );
}
