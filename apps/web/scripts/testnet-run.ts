// Runs one whole circle on Base Sepolia and writes the evidence to docs/TESTNET_RUN.md:
// create, join, pay, pay late, miss (deposit covers it), pay out, complete, private proof, verify.
//
//   node scripts/testnet-run.ts        (from apps/web; takes about 25 minutes)
//
// The first run prints a new throwaway address to fund with a little test ETH and test USDC.
// Its keys are kept in apps/web/.testnet-run.json, which git ignores. Testnet only, never real money.
import { Noir } from "@noir-lang/noir_js";
import { Barretenberg, UltraHonkBackend } from "@aztec-foundation/bb.js";
import { EXTERNAL, deployment, orbitCircleAbi, orbitCircleFactoryAbi, proofVerifierAbi, recordRegistryAbi } from "@orbit/shared";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createPublicClient, createWalletClient, erc20Abi, formatEther, formatUnits, http, parseEther, parseEventLogs, toHex, type Address, type Hex } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { baseSepolia } from "viem/chains";
import { encodeProof, idFor, leafFor, randomSalt, rootOf } from "../lib/privateProof.ts";

const FORK = process.env.FORK === "1"; // a private copy of the chain: time can be skipped
const RPC = process.env.RPC ?? "https://sepolia.base.org";
const SITE = process.env.SITE ?? "https://orbit-orcin-alpha-65.vercel.app";
const KEYS = new URL("../.testnet-run.json", import.meta.url);
const REPORT = process.env.REPORT ?? new URL("../../../docs/TESTNET_RUN.md", import.meta.url).pathname;
const FACTORY = (process.env.FACTORY ?? deployment.factory) as Address;
const VERIFIER = (process.env.VERIFIER ?? deployment.verifier) as Address;
const USDC = EXTERNAL.usdc as Address;

const CONTRIBUTION = 100_000n; // $0.10
const ROUND = 300;
const GRACE = 90;
const NEED_USDC = 3_000_000n; // $3
const NEED_ETH = parseEther("0.0004");

if (!FACTORY || !VERIFIER) throw new Error("Contracts are not deployed yet (packages/shared/deployment.json is empty).");

const saved: { keys: Hex[]; salts: string[] } = existsSync(KEYS)
  ? JSON.parse(readFileSync(KEYS, "utf8"))
  : { keys: Array.from({ length: 4 }, () => generatePrivateKey()), salts: [randomSalt().toString(), randomSalt().toString()] };
writeFileSync(KEYS, JSON.stringify(saved));

const pub = createPublicClient({ chain: baseSepolia, transport: http(RPC), pollingInterval: 1000 });
const people = saved.keys.map((key) => {
  const account = privateKeyToAccount(key);
  return { account, wallet: createWalletClient({ account, chain: baseSepolia, transport: http(RPC) }) };
});
const [A, B, C, D] = people;
type Person = (typeof people)[number];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const lines: string[] = [];
const gasBy = new Map<string, bigint>(); // per wallet, to check the funding amounts

async function retry<T>(what: string, fn: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (e) {
      // Public servers can lag a block behind; try again before giving up.
      if (attempt === 6) throw new Error(`${what}: ${e instanceof Error ? e.message.split("\n")[0] : e}`);
      await sleep(4000);
    }
  }
}

async function send(label: string, who: Person, call: Record<string, unknown>, log = true) {
  const hash = await retry(label, async () => {
    const { request } = await pub.simulateContract({ ...call, account: who.account } as never);
    return who.wallet.writeContract(request as never);
  });
  const receipt = await pub.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new Error(`${label} failed: ${hash}`);
  gasBy.set(who.account.address, (gasBy.get(who.account.address) ?? 0n) + receipt.gasUsed);
  console.log("✓", label);
  if (log) lines.push(`| ${label} | [${hash.slice(0, 10)}…](https://sepolia.basescan.org/tx/${hash}) |`);
  return receipt;
}

const usdcOf = (a: Address) => pub.readContract({ address: USDC, abi: erc20Abi, functionName: "balanceOf", args: [a] });

// ---- funding
const [eth, usdc] = await Promise.all([pub.getBalance({ address: A.account.address }), usdcOf(A.account.address)]);
const others = await Promise.all([B, C, D].map(async (p) => ({ p, eth: await pub.getBalance({ address: p.account.address }), usdc: await usdcOf(p.account.address) })));
const totalEth = others.reduce((t, o) => t + o.eth, eth);
const totalUsdc = others.reduce((t, o) => t + o.usdc, usdc);
if (totalEth < (NEED_ETH * 3n) / 4n || totalUsdc < NEED_USDC) {
  console.log(`\nFund this throwaway test address on BASE SEPOLIA, then run the script again:\n\n  ${A.account.address}\n`);
  console.log(`  test ETH : ${formatEther(NEED_ETH)} (it has ${formatEther(eth)})`);
  console.log(`  test USDC: ${formatUnits(NEED_USDC, 6)} (it has ${formatUnits(usdc, 6)}), from faucet.circle.com`);
  process.exit(1);
}
for (const o of others) {
  if (o.eth < NEED_ETH / 8n) {
    const hash = await retry("send ETH", () => A.wallet.sendTransaction({ to: o.p.account.address, value: NEED_ETH / 5n }));
    await pub.waitForTransactionReceipt({ hash });
  }
  if (o.usdc < 700_000n) await send("share test USDC", A, { address: USDC, abi: erc20Abi, functionName: "transfer", args: [o.p.account.address, 700_000n - o.usdc] }, false);
}

// ---- private proofs on for A and B, so a proof hides among more than one wallet
const registry = await pub.readContract({ address: FACTORY, abi: orbitCircleFactoryAbi, functionName: "registry" });
for (const [i, p] of [A, B].entries()) {
  const [id] = await pub.readContract({ address: registry, abi: recordRegistryAbi, functionName: "members", args: [p.account.address] });
  if (id === 0n) await send(`person ${i + 1} turns on private proofs`, p, { address: registry, abi: recordRegistryAbi, functionName: "register", args: [idFor(BigInt(saved.salts[i]))] });
}

// ---- create and join
const created = await send("create circle ($0.10, 4 people, 5-minute rounds)", A, {
  address: FACTORY,
  abi: orbitCircleFactoryAbi,
  functionName: "createCircle",
  args: [{ token: USDC, contribution: CONTRIBUTION, members: 4, roundLength: ROUND, gracePeriod: GRACE, orderMode: 0, collateralBps: 10_000 }],
});
const circle = parseEventLogs({ abi: orbitCircleFactoryAbi, logs: created.logs, eventName: "CircleCreated" })[0].args.circle;
const at = { address: circle, abi: orbitCircleAbi } as const;
for (const [i, p] of people.entries()) {
  await send(`person ${i + 1} approves the circle`, p, { address: USDC, abi: erc20Abi, functionName: "approve", args: [circle, 1_000_000n] }, false);
  await send(`person ${i + 1} joins and locks a deposit`, p, { ...at, functionName: "join" });
}
const start = Number(await pub.readContract({ ...at, functionName: "startTime" }));

async function waitUntil(time: number, why: string) {
  console.log(`  waiting: ${why}`);
  for (;;) {
    const now = Number((await pub.getBlock()).timestamp);
    if (now >= time) return;
    if (FORK) {
      await pub.request({ method: "evm_increaseTime", params: [time - now] } as never);
      await pub.request({ method: "evm_mine", params: [] } as never);
    } else await sleep(Math.min(30_000, (time - now) * 1000 + 2000));
  }
}

// ---- the four rounds
const pay = (r: number, i: number, note = "") => send(`round ${r}: person ${i + 1} pays${note}`, people[i], { ...at, functionName: "contribute" });
for (let r = 1; r <= 4; r++) {
  const deadline = start + r * ROUND;
  await waitUntil(deadline - ROUND, `round ${r} opens`);
  for (let i = 0; i < 4; i++) {
    if (r === 1 && i === 3) continue; // person 4 misses round 1
    if (r === 2 && i === 2) continue; // person 3 pays late in round 2
    await pay(r, i);
  }
  if (r === 2) {
    await waitUntil(deadline + 2, "round 2's deadline passes");
    await pay(2, 2, " late, within the grace period");
  }
  await waitUntil(deadline + GRACE + 2, `round ${r} and its grace period end`);
  await send(`round ${r} closed and paid out`, A, { ...at, functionName: "settleRound" });
}
for (const [i, p] of people.entries()) await send(`person ${i + 1} collects and completes the circle`, p, { ...at, functionName: "claimCollateral" });

// ---- private proof for person 1
const block = await pub.getBlockNumber();
const reg = { address: registry, abi: recordRegistryAbi, blockNumber: block } as const;
const [, index, onTime] = await retry("read record", () => pub.readContract({ ...reg, functionName: "members", args: [A.account.address] }));
const path = await retry("read path", () => pub.readContract({ ...reg, functionName: "pathFor", args: [index] }));
const root = await retry("read root", () => pub.readContract({ ...reg, functionName: "root" }));
const salt = BigInt(saved.salts[0]);
if (rootOf(leafFor(salt, onTime), Number(index), path) !== root) throw new Error("record does not match the registry");

console.log("  building the zero-knowledge proof...");
const compiled = JSON.parse(readFileSync(new URL("../lib/circuit.json", import.meta.url), "utf8"));
const min = 3;
const challenge = 4242n;
const { witness } = await new Noir(compiled).execute({
  salt: salt.toString(), on_time: String(onTime), missed: "0", index: index.toString(), path: path.map(String),
  root: root.toString(), min_on_time: String(min), challenge: challenge.toString(),
});
const api = await Barretenberg.new({ threads: 1 });
const { proof } = await new UltraHonkBackend(compiled.bytecode, api).generateProof(witness, { verifierTarget: "evm" });
await api.destroy();
const accepted = await retry("verify", () =>
  pub.readContract({ address: VERIFIER, abi: proofVerifierAbi, functionName: "verify", args: [toHex(proof), [root, BigInt(min), challenge].map((v) => toHex(v, { size: 32 }))] }),
);
if (!accepted) throw new Error("the verifier rejected the proof");
console.log("✓ the verifier contract accepts the proof");

const link = `${SITE}/verify#proof=${encodeProof({ root, min, challenge, proof })}`;
writeFileSync(
  REPORT,
  `# A full circle on ${FORK ? "a private copy of Base Sepolia (rehearsal)" : "Base Sepolia"}

Run ${new Date().toISOString().slice(0, 10)} by \`apps/web/scripts/testnet-run.ts\`. Circle: [${circle}](https://sepolia.basescan.org/address/${circle})

Person 4 missed round 1 (their deposit covered it and they lost their own payout). Person 3 paid round 2 late.

| Step | Transaction |
|---|---|
${lines.join("\n")}

**Private proof:** the verifier contract accepted "at least ${min} on-time payments and none missed" for person 1.
[Open it as the landlord](${link}) (request code ${challenge}).
`,
);
console.log("gas per wallet:", [...gasBy.values()].map(String).join(", "));
console.log(`\nDONE. Report written to ${REPORT}`);
process.exit(0);
