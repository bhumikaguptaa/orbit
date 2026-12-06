import Link from "next/link";

const levels = ["12", "24", "36"];

export default function Share() {
  return (
    <>
      <div className="card">
        <h2>Share my payment record</h2>
        <p>Show a landlord or lender that you pay on time, without revealing anything else.</p>
        <h3>What they see</h3>
        <p>Only a yes or no: &quot;N or more on-time payments, 0 defaults.&quot;</p>
        <h3>What stays private</h3>
        <p>Circle names, co-members, amounts and your wallet address.</p>
      </div>
      <div className="card">
        <h2>Choose a record length</h2>
        {levels.map((n) => (
          <Link key={n} className="btn secondary" href={`/verify?min=${n}`}>{n}+ on-time payments</Link>
        ))}
        <p className="note">Demo: the result is simulated.</p>
      </div>
    </>
  );
}
