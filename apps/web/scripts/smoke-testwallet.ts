// Checks the test-wallet provider the way wagmi uses it. Run: anvil --chain-id 84532, then
// NEXT_PUBLIC_BASE_SEPOLIA_RPC_URL=http://127.0.0.1:8545 node scripts/smoke-testwallet.ts
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { createPublicClient, createWalletClient, custom, http, erc20Abi, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia } from "viem/chains";

const store = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) },
});
const { testWallet } = await import("../lib/testWallet.ts");

const RPC = "http://127.0.0.1:8545";
const pub = createPublicClient({ chain: baseSepolia, transport: http(RPC) });
const deployer = createWalletClient({
  account: privateKeyToAccount("0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"),
  chain: baseSepolia,
  transport: http(RPC),
});

const connector = (testWallet() as unknown as (c: unknown) => { connect(): Promise<{ accounts: Hex[]; chainId: number }>; getProvider(): Promise<{ request(a: { method: string; params?: unknown }): Promise<unknown> }> })({});
const { accounts, chainId } = await connector.connect();
assert.equal(chainId, 84532);
const me = accounts[0];
const provider = await connector.getProvider();
assert.deepEqual(await provider.request({ method: "eth_accounts" }), [me]);
assert.equal(await provider.request({ method: "eth_chainId" }), "0x14a34");
assert.equal((await connector.connect()).accounts[0], me, "same wallet on reconnect");

// reads fall through to the RPC
assert.equal(typeof (await provider.request({ method: "eth_blockNumber" })), "string");

// fund it, then write a contract through the provider, as wagmi would
await pub.request({ method: "anvil_setBalance", params: [me, "0xDE0B6B3A7640000"] } as never);
const json = JSON.parse(readFileSync(new URL("../../../packages/contracts/out/MockUSDC.sol/MockUSDC.json", import.meta.url), "utf8"));
const dep = await pub.waitForTransactionReceipt({ hash: await deployer.deployContract({ abi: json.abi, bytecode: json.bytecode.object }) });
const usdc = dep.contractAddress!;
const wallet = createWalletClient({ account: me, chain: baseSepolia, transport: custom(provider as never) });
const hash = await wallet.writeContract({ address: usdc, abi: [{ type: "function", name: "approve", inputs: [{ name: "spender", type: "address" }, { name: "amount", type: "uint256" }], outputs: [{ type: "bool" }], stateMutability: "nonpayable" }], functionName: "approve", args: [deployer.account.address, 123n] });
const receipt = await pub.waitForTransactionReceipt({ hash });
assert.equal(receipt.status, "success");
assert.equal(receipt.from.toLowerCase(), me.toLowerCase());
assert.equal(await pub.readContract({ address: usdc, abi: erc20Abi, functionName: "allowance", args: [me, deployer.account.address] }), 123n);

// message signing
const sig = await wallet.signMessage({ account: me, message: "hello" });
assert.match(sig, /^0x[0-9a-f]{130}$/);
console.log("test wallet smoke passed");
