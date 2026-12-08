import { Suspense } from "react";
import HostLobby from "@/components/demo/HostLobby";

export default function HostPage({ params }: PageProps<"/host/[slug]">) {
  return (
    <Suspense fallback={<p>Loading lobby...</p>}>
      {params.then(({ slug }) => <HostLobby slug={slug} />)}
    </Suspense>
  );
}
