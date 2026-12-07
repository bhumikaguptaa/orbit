import { Suspense } from "react";
import VerifyView from "@/components/VerifyView";

export default function Verify() {
  return (
    <Suspense fallback={<p>Loading...</p>}>
      <VerifyView />
    </Suspense>
  );
}
