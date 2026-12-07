import Link from "next/link";
import FundCard from "@/components/FundCard";

export default function CircleHub() {
  return (
    <>
    <FundCard />
    <div className="card narrow">
      <h1>Your circle</h1>
      <p>Start a new savings circle, or join one with an invite code.</p>
      <Link className="btn" href="/circle/create">Create a circle</Link>
      <Link className="btn secondary" href="/circle/join">Have an invite? Join a circle</Link>
      <Link className="btn secondary" href="/record">My record</Link>
    </div>
    </>
  );
}
