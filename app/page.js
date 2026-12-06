"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function SignUp() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  function signUp() {
    setLoading(true);
    setTimeout(() => router.push("/circle"), 1200);
  }

  return (
    <div className="card">
      <h1>Save together. Build credit.</h1>
      <p>Your savings circle, with the pot held by code instead of a person.</p>
      <button onClick={signUp} disabled={loading}>
        {loading ? "Checking Face ID..." : "Continue with Face ID"}
      </button>
      <p className="note">No seed phrase. No password.</p>
    </div>
  );
}