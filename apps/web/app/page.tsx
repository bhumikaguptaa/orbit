import SignIn from "@/components/SignIn";

const STEPS = [
  ["Start a circle", "Choose the amount, the people and who goes first. The rules lock."],
  ["Pay each round", "The pot is held by code, not a person. A deposit covers anyone who stops."],
  ["Prove your record", "Show a landlord you pay on time without showing who you are."],
];

export default function SignUp() {
  return (
    <div className="narrow">
      <div className="card">
        <h1>Save together. Build credit.</h1>
        <p>Your savings circle, with the pot held by code instead of a person.</p>
        <SignIn />
        <p className="note">Test money only, on the Base Sepolia network.</p>
      </div>
      <div className="card">
        <h2>How it works</h2>
        <ol>
          {STEPS.map(([title, text]) => (
            <li key={title}><b>{title}.</b> {text}</li>
          ))}
        </ol>
      </div>
    </div>
  );
}
