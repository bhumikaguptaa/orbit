"use client";
import PrivateShare from "@/components/PrivateShare";
import RequireWallet from "@/components/RequireWallet";
import { VERIFIER_ADDRESS } from "@/lib/contracts";

export default function ShareView() {
  return (
    <RequireWallet>
      <PrivateShare verifier={VERIFIER_ADDRESS} />
    </RequireWallet>
  );
}
