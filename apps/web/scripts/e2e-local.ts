// Browser end-to-end test on a local chain. Run by the helper script in the session scratchpad.
// Needs: anvil --chain-id 84532, the app running with local env, and playwright-core (path in PW_PATH).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createPublicClient, createWalletClient, http, erc20Abi, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia } from "viem/chains";

const { chromium } = await import(process.env.PW_PATH!);
const APP = process.env.APP ?? "http://localhost:3100";
const RPC = "http://127.0.0.1:8545";
const SHOTS = process.env.SHOTS ?? ".";
const { usdc, factory } = JSON.parse(process.env.ADDRS!) as { usdc: Hex; factory: Hex };

const pub = createPublicClient({ chain: baseSepolia, transport: http(RPC) });
const deployer = createWalletClient({
  account: privateKeyToAccount("0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"),
  chain: baseSepolia,
  transport: http(RPC),
});
const mintAbi = [{ type: "function", name: "mint", inputs: [{ name: "to", type: "address" }, { name: "amount", type: "uint256" }], outputs: [], stateMutability: "nonpayable" }] as const;
const rpc = (method: string, params: unknown[]) => pub.request({ method, params } as never);

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const errors: string[] = [];

async function person(name: string) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e: Error) => errors.push(`${name}: ${e.message}`));
  page.on("console", (m: { type(): string; text(): string }) => {
    if (m.type() === "error" && !/favicon|Download the React DevTools/.test(m.text())) errors.push(`${name} console: ${m.text()}`);
  });
  page.on("requestfailed", (r: { url(): string; failure(): { errorText: string } | null }) => errors.push(`${name} requestfailed: ${r.url().slice(0, 120)} ${r.failure()?.errorText}`));
  page.on("response", (r: { url(): string; status(): number }) => { if (r.status() >= 400) errors.push(`${name} http ${r.status()}: ${r.url().slice(0, 120)}`); });
  await page.goto(APP);
  await page.getByRole("button", { name: /Use a test wallet/ }).click();
  await page.waitForURL("**/circle");
  const key = (await page.evaluate(() => localStorage.getItem("orbit-test-wallet-key"))) as Hex;
  const address = privateKeyToAccount(key).address;
  await rpc("anvil_setBalance", [address, "0x56BC75E2D63100000"]); // 100 ETH
  await pub.waitForTransactionReceipt({ hash: await deployer.writeContract({ address: usdc, abi: mintAbi, functionName: "mint", args: [address, 10_000_000_000n] }) });
  return { name, page, address };
}

const step = (s: string) => console.log("•", s);

const people = [];
for (const n of ["Ann", "Ben", "Cy", "Dee"]) people.push(await person(n)); // sequential: one funder, one nonce line
const [A, B, C, D] = people;
step("four people signed in with test wallets and funded");

// ---- Create: validation, then a real circle
await A.page.goto(`${APP}/circle/create`);
await A.page.fill("#members", "3");
await A.page.getByText("Members must be 4 to 20.").waitFor();
assert.equal(await A.page.getByRole("button", { name: "Create circle" }).isDisabled(), true);
await A.page.fill("#amount", "0");
await A.page.getByText(/whole dollar amount/).waitFor();
step("create form shows inline errors and disables the button");
await A.page.fill("#amount", "100");
await A.page.fill("#members", "4");
await A.page.selectOption("#length", "3600");
await A.page.getByText("Safety deposit").waitFor();
await A.page.screenshot({ path: `${SHOTS}/01-create.png` });
await A.page.getByRole("button", { name: "Create circle" }).click();
await A.page.waitForURL(/\/circle\/0x[0-9a-fA-F]{40}\/invite/, { timeout: 60_000 });
const circle = A.page.url().match(/0x[0-9a-fA-F]{40}/)![0];
step(`circle created on chain: ${circle}`);

// ---- Join, one by one
for (const p of [A, B, C, D]) {
  await p.page.goto(`${APP}/circle/${circle}`);
  try {
    await p.page.getByRole("button", { name: /^Join and lock/ }).click({ timeout: 20_000 });
  } catch (e) {
    await p.page.screenshot({ path: `${SHOTS}/FAIL-join-${p.name}.png`, fullPage: true });
    console.log("PAGE TEXT:", (await p.page.locator("main").innerText()).slice(0, 600));
    console.log("ERRORS SO FAR:", errors.slice(0, 12).join("\n"));
    throw e;
  }
  await p.page.getByText("You are in").or(p.page.getByText(/Round 1 of 4/)).first().waitFor({ timeout: 60_000 });
}
step("all four joined; circle is running");
await A.page.reload();
await A.page.getByText("Round 1 of 4").waitFor();
await A.page.screenshot({ path: `${SHOTS}/02-running.png`, fullPage: true });

// ---- Round 1: A, B, C pay; D skips
for (const p of [A, B, C]) {
  await p.page.goto(`${APP}/circle/${circle}`);
  await p.page.getByRole("button", { name: /^Pay \$100/ }).click();
  await p.page.getByText("You paid this round").waitFor({ timeout: 60_000 });
}
step("A, B, C paid round 1; D did not");
await A.page.reload();
await A.page.getByText("3/4 paid").waitFor({ timeout: 30_000 });
await A.page.waitForTimeout(1500);
await A.page.screenshot({ path: `${SHOTS}/03-paid.png`, fullPage: true });

// ---- Round ends, anyone closes it
await rpc("evm_increaseTime", [3600]);
await rpc("evm_mine", []);
await A.page.reload();
await A.page.getByRole("button", { name: "Close round 1" }).click();
await A.page.getByText(/received \$400 for round 1/).first().waitFor({ timeout: 60_000 });
await A.page.waitForTimeout(1500);
await A.page.screenshot({ path: `${SHOTS}/04-settled.png`, fullPage: true });
step("round 1 closed: winner received $400 in full (D's miss covered by D's deposit)");
await D.page.goto(`${APP}/circle/${circle}`);
await D.page.getByText(/You missed round 1/).first().waitFor({ timeout: 30_000 });
step("D sees their own missed payment in the live activity");

// ---- Record, share, verify
await A.page.goto(`${APP}/record`);
await A.page.getByText("On-time payments").waitFor();
await A.page.screenshot({ path: `${SHOTS}/05-record.png` });
// The landlord (no wallet, no sign-in) asks for a proof.
const landlordCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const landlord = await landlordCtx.newPage();
landlord.on("pageerror", (e: Error) => errors.push(`landlord: ${e.message}`));
await landlord.goto(`${APP}/verify`);
await landlord.selectOption("#need", "1");
await landlord.getByRole("button", { name: "Make request" }).click();
const code = (await landlord.getByRole("status").filter({ hasText: "Request code" }).locator("b").innerText()).trim();
step("landlord made a request code");

// A turns on private proofs and makes one for that request.
await A.page.goto(`${APP}/share?min=1&code=${code}`);
await A.page.getByRole("button", { name: "Turn on" }).click();
await A.page.getByRole("button", { name: "Make private proof" }).waitFor({ timeout: 60_000 });
await A.page.getByRole("button", { name: "Make private proof" }).click();
await A.page.getByText("Proof ready").waitFor({ timeout: 240_000 });
const proofUrl = (await A.page.getByRole("link", { name: "Preview what they will see" }).getAttribute("href"))!;
await A.page.screenshot({ path: `${SHOTS}/06-proof-ready.png`, fullPage: true });
assert.ok(!proofUrl.toLowerCase().includes(A.address.slice(2).toLowerCase()), "the proof link must not contain the address");
step("A built a private proof in the browser");

await landlord.goto(proofUrl);
await landlord.getByText("✅ At least 1 on-time payment and none missed").waitFor({ timeout: 60_000 });
await landlord.getByText("It matches a request made on this device").waitFor();
assert.ok(!(await landlord.locator("main").innerText()).includes(A.address.slice(0, 6)));
await landlord.screenshot({ path: `${SHOTS}/06-verify-pass.png` });
step("landlord checks it with no wallet and sees only the claim");

// Tampering: claim a higher minimum than was proven.
const bytes = Buffer.from(proofUrl.split("#proof=")[1], "base64url");
bytes[63] = 12;
await landlord.goto(`${APP}/verify#proof=${bytes.toString("base64url")}`);
await landlord.reload();
await landlord.getByText("❌ This proof is not valid").waitFor({ timeout: 60_000 });
step("an edited proof claiming 12 payments is rejected");

await D.page.goto(`${APP}/share`);
await D.page.getByRole("button", { name: "Turn on" }).click();
await D.page.getByText("A record with a missed payment cannot be proven clean.").waitFor({ timeout: 60_000 });
step("D, who missed a payment, cannot make a clean proof");

// ---- Run the circle to the end
for (let r = 2; r <= 4; r++) {
  for (const p of [A, B, C, D]) {
    await p.page.goto(`${APP}/circle/${circle}`);
    await p.page.getByRole("button", { name: /^Pay \$100/ }).click({ timeout: 30_000 });
    await p.page.getByText("You paid this round").waitFor({ timeout: 60_000 });
  }
  await rpc("evm_increaseTime", [3600]);
  await rpc("evm_mine", []);
  await A.page.goto(`${APP}/circle/${circle}`);
  await A.page.getByRole("button", { name: `Close round ${r}` }).click({ timeout: 30_000 });
  await A.page.getByRole("button", { name: `Close round ${r}` }).waitFor({ state: "detached", timeout: 60_000 });
}
await A.page.getByRole("button", { name: "Collect and finish" }).click({ timeout: 30_000 });
await A.page.getByRole("heading", { name: /Circle completed/ }).waitFor({ timeout: 60_000 });
await A.page.getByRole("button", { name: "Show under the hood" }).click();
await A.page.getByText("claimCollateral()").waitFor();
await A.page.screenshot({ path: `${SHOTS}/08-completed.png`, fullPage: true });
step("all four rounds done; A collected; under the hood shows the function, events and gas");

await A.page.goto(`${APP}/record`);
await A.page.getByText(/Round 1: on time/).waitFor({ timeout: 30_000 });
assert.equal(await A.page.locator(".row", { hasText: "Circle completed" }).getByText("earned").count(), 1);
await A.page.screenshot({ path: `${SHOTS}/05-record.png`, fullPage: true });
step("record shows payment history and the completion badge");

// ---- Auction circle
await A.page.goto(`${APP}/circle/create`);
await A.page.fill("#amount", "100");
await A.page.fill("#members", "4");
await A.page.selectOption("#length", "3600");
await A.page.selectOption("#mode", "2");
await A.page.getByRole("button", { name: "Create circle" }).click();
await A.page.waitForURL(/\/circle\/0x[0-9a-fA-F]{40}\/invite/, { timeout: 60_000 });
const auction = A.page.url().match(/0x[0-9a-fA-F]{40}/)![0];
for (const p of [A, B, C, D]) {
  await p.page.goto(`${APP}/circle/${auction}`);
  await p.page.getByRole("button", { name: "Join and lock $300" }).click({ timeout: 30_000 });
  await p.page.getByText("You are in").or(p.page.getByText(/Round 1 of 4/)).first().waitFor({ timeout: 60_000 });
}
await C.page.goto(`${APP}/circle/${auction}`);
await C.page.fill("#bid", "60");
await C.page.getByRole("button", { name: "Place bid" }).click();
await C.page.getByText("Highest bid: $60 by You.").waitFor({ timeout: 60_000 });
for (const p of [A, B, C, D]) {
  await p.page.goto(`${APP}/circle/${auction}`);
  await p.page.getByRole("button", { name: /^Pay \$100/ }).click({ timeout: 30_000 });
  await p.page.getByText("You paid this round").waitFor({ timeout: 60_000 });
}
await rpc("evm_increaseTime", [3600]);
await rpc("evm_mine", []);
await C.page.reload();
await C.page.getByRole("button", { name: "Close round 1" }).click({ timeout: 30_000 });
await C.page.getByText(/received \$340 for round 1 after a winning bid of \$60/).first().waitFor({ timeout: 60_000 });
await C.page.screenshot({ path: `${SHOTS}/09-auction.png`, fullPage: true });
step("auction: C bid $60, received $340, the others share the $60");

// ---- Phone width: nothing may scroll sideways
await A.page.setViewportSize({ width: 390, height: 844 });
for (const path of ["/", "/circle", "/circle/create", `/circle/${auction}`, "/record", "/share", "/verify", "/demo"]) {
  await A.page.goto(`${APP}${path}`);
  await A.page.waitForTimeout(1500);
  const width = await A.page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(width <= 390, `${path} is ${width}px wide on a 390px phone`);
}
await A.page.goto(`${APP}/circle/${auction}`);
await A.page.waitForTimeout(2000);
await A.page.screenshot({ path: `${SHOTS}/10-phone.png`, fullPage: true });
await A.page.setViewportSize({ width: 1280, height: 900 });
step("every screen fits a 390px phone");

await A.page.goto(`${APP}/demo`);
await A.page.getByText("Circle 1", { exact: true }).waitFor({ timeout: 30_000 });
assert.equal(await A.page.getByText("not tested").count(), 0, "every security claim has a passing test");
await A.page.screenshot({ path: `${SHOTS}/07-demo.png`, fullPage: true });
step("proof page lists the circle, wallet, security claims and test results");

assert.deepEqual(errors, [], `browser errors:\n${errors.join("\n")}`);
console.log("E2E PASSED");
await browser.close();
