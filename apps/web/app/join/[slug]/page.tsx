import { Suspense } from "react";
import GuestView from "@/components/demo/GuestView";

export default function GuestPage({ params }: PageProps<"/join/[slug]">) {
  return (
    <Suspense fallback={<p>Loading circle...</p>}>
      {params.then(({ slug }) => <GuestView slug={slug} />)}
    </Suspense>
  );
}
