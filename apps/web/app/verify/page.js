import { Suspense } from "react";
import { io } from "next/cache";

export default function Verify({ searchParams }) {
  return (
    <div className="card">
      <h2>Payment record check (demo)</h2>
      <Suspense fallback={<p>Checking record...</p>}>
        <Result searchParams={searchParams} />
      </Suspense>
      <p>Not shown: names of circles, co-members, amounts or wallet address.</p>
    </div>
  );
}

async function Result({ searchParams }) {
  const { min } = await searchParams;
  const count = ["12", "24", "36"].includes(min) ? min : "12";
  await io();

  return (
    <>
      <h1>✅ {count}+ on-time payments, 0 defaults</h1>
      <p>Simulated result, checked {new Date().toLocaleDateString("en-US")}.</p>
    </>
  );
}