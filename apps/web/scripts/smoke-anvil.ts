// Local integration check: run `anvil`, then `node scripts/smoke-anvil.ts` (after `forge build`).
// Uses Anvil's public, well-known test keys. Never use these keys anywhere else.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { createPublicClient, createWalletClient, http, erc20Abi, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { foundry } from "viem/chains";
import { loadCircle, loadEvents, type CircleState } from "../lib/chain.ts";
import { toFeed } from "../lib/feed.ts";
import { orbitCircleAbi } from "../lib/abi/OrbitCircle.ts";
import { orbitCircleFactoryAbi } from "../lib/abi/OrbitCircleFactory.ts";

const KEYS: Hex[] = [
  "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
  "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d",
  "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a",
  "0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6",
];
const out = (n: string) => JSON.parse(readFileSync(new URL(`../../../packages/contracts/out/${n}.sol/${n}.json`, import.meta.url), "utf8"));
const mockAbi = [{ type: "function", name: "mint", inputs: [{ name: "to", type: "address" }, { name: "amount", type: "uint256" }], outputs: [], stateMutability: "nonpayable" }] as const;

const pub = createPublicClient({ chain: foundry, transport: http("http://127.0.0.1:8545") });
const accounts = KEYS.map((k) => privateKeyToAccount(k));
const wallets = accounts.map((account) => createWalletClient({ account, chain: foundry, transport: http("http://127.0.0.1:8545") }));
const wait = (hash: Hex) => pub.waitForTransactionReceipt({ hash });
const rpc = (method: string, params: unknown[]) => pub.request({ method, params } as never);

const usdcJson = out("MockUSDC");
const usdcDeploy = await wait(await wallets[0].deployContract({ abi: usdcJson.abi, bytecode: usdcJson.bytecode.object }));
const usdc = usdcDeploy.contractAddress!;
for (const a of accounts) await wait(await wallets[0].writeContract({ address: usdc, abi: mockAbi, functionName: "mint", args: [a.address, 10_000_000_000n] }));

const factoryJson = out("OrbitCircleFactory");
const fDeploy = await wait(await wallets[0].deployContract({ abi: factoryJson.abi, bytecode: factoryJson.bytecode.object }));
const factory = fDeploy.contractAddress!;
const created = await wait(await wallets[0].writeContract({ address: factory, abi: orbitCircleFactoryAbi, functionName: "createCircle", args: [usdc, 100_000_000n, 4n, 10_000n, 3600n] }));
const circle = (await pub.readContract({ address: factory, abi: orbitCircleFactoryAbi, functionName: "circles", args: [0n] })) as Hex;
assert.ok(created.status === "success");

let s: CircleState = await loadCircle(pub, circle, accounts[0].address);
assert.equal(s.memberCount, 4);
assert.equal(s.nextCollateral, 300_000_000n); // position 1 of 4: max(0, 3) * $100

for (let i = 0; i < 4; i++) {
  const need: bigint = s.nextCollateral;
  await wait(await wallets[i].writeContract({ address: usdc, abi: erc20Abi, functionName: "approve", args: [circle, 10_000_000_000n] }));
  await wait(await wallets[i].writeContract({ address: circle, abi: orbitCircleAbi, functionName: "join" }));
  s = await loadCircle(pub, circle, accounts[i].address);
  assert.equal(s.members.length, i + 1);
  assert.equal(s.me?.collateral, need);
}
assert.equal(s.currentRound, 1);

// Round 1: member 4 (index 3) skips
for (let i = 0; i < 3; i++) await wait(await wallets[i].writeContract({ address: circle, abi: orbitCircleAbi, functionName: "pay" }));
s = await loadCircle(pub, circle, accounts[0].address);
assert.deepEqual(s.paidThisRound, [true, true, true, false]);
await rpc("evm_increaseTime", [3600]);
await rpc("evm_mine", []);
await wait(await wallets[0].writeContract({ address: circle, abi: orbitCircleAbi, functionName: "settleRound" }));

s = await loadCircle(pub, circle, accounts[3].address);
assert.equal(s.settledRounds, 1);
assert.equal(s.rounds[0].paidOut, 400_000_000n); // recipient paid in full: the miss was covered by collateral
assert.equal(s.rounds[0].shortfall, 0n);
assert.equal(s.me?.defaults, 1);

const feed = toFeed(await loadEvents(pub, circle, s.createdAt), accounts[3].address);
for (const f of feed) console.log("-", f.text);
assert.ok(feed.some((f) => /You missed round 1/.test(f.text)));
assert.ok(feed.some((f) => /received \$400 for round 1/.test(f.text)));
console.log("smoke test passed");
