import { Suspense } from "react";
import { isAddress } from "viem";
import CircleView from "@/components/circle/CircleView";

export default function CirclePage({ params }: PageProps<"/circle/[address]">) {
  return (
    <Suspense fallback={<p>Loading circle...</p>}>
      <Inner params={params} />
    </Suspense>
  );
}

async function Inner({ params }: Pick<PageProps<"/circle/[address]">, "params">) {
  const { address } = await params;
  if (!isAddress(address)) return <div className="card"><h2>Not a circle address</h2></div>;
  return <CircleView address={address} />;
}
