import { Suspense } from "react";
import { isAddress } from "viem";
import InviteView from "@/components/circle/InviteView";

export default function InvitePage({ params }: PageProps<"/circle/[address]/invite">) {
  return (
    <Suspense fallback={<p>Loading...</p>}>
      <Inner params={params} />
    </Suspense>
  );
}

async function Inner({ params }: Pick<PageProps<"/circle/[address]/invite">, "params">) {
  const { address } = await params;
  if (!isAddress(address)) return <div className="card"><h2>Not a circle address</h2></div>;
  return <InviteView address={address} />;
}
