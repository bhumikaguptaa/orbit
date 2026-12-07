"use client";
import { EXTERNAL, deployment, orbitCircleFactoryAbi } from "@orbit/shared";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { erc20Abi, formatEther } from "viem";
import { useBalance, useConnection, usePublicClient, useReadContract } from "wagmi";
import { EXPLORER, FACTORY_ADDRESS, USDC_ADDRESS, VERIFIER_ADDRESS } from "@/lib/contracts";
import evidence from "@/lib/evidence.json";
import { shortAddress } from "@/lib/feed";
import { formatUsd } from "@/lib/money";
import { nickname } from "@/lib/names";
import { useMounted } from "@/lib/useMounted";

function Out({ href, children }: { href: string; children: React.ReactNode }) {
  return <a href={href} target="_blank" rel="noreferrer">{children}</a>;
}

// Each protection is paired with the test that proves it.
const PROTECTIONS: { claim: string; tests: string[] }[] = [
  { claim: "Someone who stops paying cannot leave the group short", tests: ["test_attack_lastMemberSkipsEveryRound", "test_attack_middleMemberSkipsEveryRound"] },
  { claim: "The vault always holds what it owes, whatever order things happen in", tests: ["invariant_vaultCoversDepositsAndReserve", "invariant_noMoneyCreatedOrLost"] },
  { claim: "A hostile token cannot re-enter the contract to be paid twice", tests: ["test_reentryDuringPayIsBlocked", "test_reentryDuringPayoutIsBlocked"] },
  { claim: "Outsiders cannot take money, and nobody can withdraw twice", tests: ["test_outsiderCannotTakeMoney", "test_cannotWithdrawTwice"] },
  { claim: "A refunded circle can never start", tests: ["test_refundedCircleCanNeverStart", "test_anAnswerAfterRefundsOpenCannotStartTheCircle"] },
  { claim: "Only Chainlink's verified number sets a random order", tests: ["test_onlyTheRandomizerCanSetTheOrder", "test_aSecondAnswerChangesNothing"] },
  { claim: "An auction pays everyone once and keeps no money back", tests: ["test_fullAuctionPaysEveryoneOnceAndEmptiesTheVault"] },
  { claim: "A private proof checks out on-chain, and changing its claim breaks it", tests: ["test_realProofVerifiesOnChain", "test_changedProofClaimsAreRejected"] },
  { claim: "A missed payment cancels earlier clean proofs", tests: ["test_aMissCancelsOlderProofs"] },
  { claim: "Underpayment is always shown, never silent", tests: ["test_shortfallIsVisible"] },
];

const LIMITS = [
  "Not audited by anyone outside the team. Test money only.",
  "With a fixed order, people could race to join first. Random and auction orders avoid that.",
  "Nothing stops one person from taking several seats with several wallets.",
  "If every member misses a payment, the held-back money stays locked in the contract.",
  "A private proof does not show that the sender owns it. A request code only stops it being reused elsewhere.",
  "With few users, a private proof hides you among very few wallets.",
  "Any member's missed payment makes earlier proofs out of date.",
  "The demo signs in with a browser test wallet. Coinbase passkey sign-in did not work on this test network.",
];

export default function DemoView() {
  const client = usePublicClient();
  const mounted = useMounted();
  const { address } = useConnection();
  const eth = useBalance({ address, query: { enabled: !!address } });
  const usdc = useReadContract({ address: USDC_ADDRESS, abi: erc20Abi, functionName: "balanceOf", args: address ? [address] : undefined, query: { enabled: !!address } });
  const circles = useQuery({
    queryKey: ["all-circles"],
    queryFn: async () => {
      const n = Number(await client!.readContract({ address: FACTORY_ADDRESS, abi: orbitCircleFactoryAbi, functionName: "circlesLength" }));
      return Promise.all(Array.from({ length: n }, (_, i) => client!.readContract({ address: FACTORY_ADDRESS, abi: orbitCircleFactoryAbi, functionName: "circles", args: [BigInt(i)] })));
    },
    enabled: !!client,
    refetchInterval: 15_000,
  });

  const passed = new Set(evidence.contractTests.filter((t) => t.passed).map((t) => t.name));

  return (
    <div className="grid">
      <div>
        <div className="card">
          <h2>Smart contracts (live on Base Sepolia)</h2>
          {(
            [
              ["Circle factory", FACTORY_ADDRESS],
              ["Record registry", deployment.registry],
              ["Private proof verifier", VERIFIER_ADDRESS],
              ["Random order (Chainlink VRF)", deployment.randomizer],
              ["Attestations (EAS)", EXTERNAL.eas],
              ["Test USDC token", USDC_ADDRESS],
            ] as const
          )
            .filter(([, a]) => a)
            .map(([label, a]) => (
              <div className="row" key={label}><span>{label}</span><Out href={`${EXPLORER}/address/${a}`}>{shortAddress(a)}</Out></div>
            ))}
          {deployment.factory && (
            <>
              <div className="row"><span>Deploy transaction</span><Out href={`${EXPLORER}/tx/${deployment.factoryTx}`}>{shortAddress(deployment.factoryTx)}</Out></div>
              <div className="row"><span>Source matches the deployed code</span><Out href={`https://repo.sourcify.dev/84532/${deployment.factory}`}>Check on Sourcify</Out></div>
            </>
          )}
          <h3>Circles created</h3>
          {circles.isLoading && <p>Reading the chain...</p>}
          {circles.data?.length === 0 && <p className="note">None yet.</p>}
          {circles.data?.map((c, i) => (
            <div className="row" key={c}>
              <Link href={`/circle/${c}`}>Circle {i + 1}</Link>
              <Out href={`${EXPLORER}/address/${c}`}>{shortAddress(c)}</Out>
            </div>
          ))}
        </div>

        <div className="card">
          <h2>Your wallet</h2>
          {mounted && address ? (
            <>
              <div className="row"><span>{nickname(address)}</span><Out href={`${EXPLORER}/address/${address}`}>{shortAddress(address)}</Out></div>
              <div className="row"><span>Test ETH</span><b>{eth.data ? Number(formatEther(eth.data.value)).toFixed(5) : "..."}</b></div>
              <div className="row"><span>Test USDC</span><b>{usdc.data !== undefined ? formatUsd(usdc.data) : "..."}</b></div>
              <Link className="btn secondary" href="/record">My payment record</Link>
              <Link className="btn secondary" href="/share">Share a proof</Link>
            </>
          ) : (
            <p><Link href="/">Sign in</Link> to see your wallet and proof here.</p>
          )}
        </div>
      </div>

      <div>
        <div className="card">
          <h2>Security</h2>
          <p>No owner, no admin, no upgrades and no fees: nobody, including us, can move a circle&apos;s money. Uses OpenZeppelin SafeERC20 and ReentrancyGuard.</p>
          {PROTECTIONS.map((p) => (
            <div className="row" key={p.claim}>
              <span>{p.claim}</span>
              <b>{p.tests.every((t) => passed.has(t)) ? "✓ tested" : "not tested"}</b>
            </div>
          ))}
          <h3>Known limits</h3>
          <ul>{LIMITS.map((l) => <li key={l}>{l}</li>)}</ul>
        </div>

        <div className="card">
          <h2>Test results</h2>
          <div className="row"><span>Contract tests passing</span><b>{passed.size} of {evidence.contractTests.length}</b></div>
          <div className="row"><span>Lines of the circle contract tested</span><b>{evidence.coverage.lines}</b></div>
          <div className="row"><span>Decision branches tested</span><b>{evidence.coverage.branches}</b></div>
          <div className="row"><span>Lines of the record registry tested</span><b>{evidence.registryLines}</b></div>
          <div className="row"><span>App unit tests passing</span><b>{evidence.unitTestsPassed}</b></div>
          <p className="note">Recorded {evidence.generated} by scripts/gen-evidence.py.</p>
          <details>
            <summary>Show every contract test</summary>
            <ul>{evidence.contractTests.map((t) => <li key={t.name}>{t.passed ? "✓" : "✗"} <code>{t.name}</code></li>)}</ul>
          </details>
        </div>
      </div>
    </div>
  );
}
