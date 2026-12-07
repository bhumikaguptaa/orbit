import SignIn from "@/components/SignIn";

export default function SignUp() {
  return (
    <div className="card narrow">
      <h1>Save together. Build credit.</h1>
      <p>Your savings circle, with the pot held by code instead of a person.</p>
      <SignIn />
      <p className="note">No seed phrase. No password.</p>
    </div>
  );
}
