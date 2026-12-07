// Deploys MockUSDC and the factory to a local Anvil (started with `anvil --chain-id 84532`).
// Prints JSON with both addresses. Uses Anvil's public test key; never use it anywhere else.
import { readFileSync } from "node:fs";
import { createPublicClient, createWalletClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia } from "viem/chains";

const RPC = process.env.RPC ?? "http://127.0.0.1:8545";
const pub = createPublicClient({ chain: baseSepolia, transport: http(RPC) });
const wallet = createWalletClient({
  account: privateKeyToAccount("0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"),
  chain: baseSepolia,
  transport: http(RPC),
});
const out = (n: string) => JSON.parse(readFileSync(new URL(`../../../packages/contracts/out/${n}.sol/${n}.json`, import.meta.url), "utf8"));

async function deploy(name: string) {
  const j = out(name);
  const r = await pub.waitForTransactionReceipt({ hash: await wallet.deployContract({ abi: j.abi, bytecode: j.bytecode.object }) });
  return r.contractAddress!;
}
console.log(JSON.stringify({ usdc: await deploy("MockUSDC"), factory: await deploy("OrbitCircleFactory") }));
