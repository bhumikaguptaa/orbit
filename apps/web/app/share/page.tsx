import { Suspense } from "react";
import ShareView from "@/components/ShareView";

export default function Share() {
  return (
    <Suspense fallback={<p>Loading...</p>}>
      <ShareView />
    </Suspense>
  );
}
