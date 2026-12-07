"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { isAddress } from "viem";

// Accepts a circle address, or a full invite link that ends in one.
function parse(input: string) {
  const m = input.match(/0x[a-fA-F0-9]{40}/);
  return m && isAddress(m[0]) ? m[0] : null;
}

export default function Join() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const address = parse(code);

  return (
    <div className="narrow">
      <div className="card">
        <h2>Join a circle</h2>
        <label htmlFor="code">Invite link or circle address</label>
        <input id="code" value={code} onChange={(e) => setCode(e.target.value.trim())} placeholder="Paste the link you were sent" />
        {code && !address && <p role="alert" className="note">That does not look like a circle link or address.</p>}
      </div>
      <button onClick={() => address && router.push(`/circle/${address}`)} disabled={!address}>Look at this circle</button>
    </div>
  );
}
