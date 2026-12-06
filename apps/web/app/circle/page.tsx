import Link from "next/link";

export default function CircleHub() {
  return (
    <div className="card">
      <h1>Your circle</h1>
      <p>Start a new savings circle, or join one with an invite code.</p>
      <Link className="btn" href="/circle/create">Create a circle</Link>
      <Link className="btn secondary" href="/circle/join">Have an invite? Join a circle</Link>
    </div>
  );
}
