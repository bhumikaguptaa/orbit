// Deploys MockUSDC, the factory and the proof verifier to a local Anvil (`anvil --chain-id 84532`).
// Prints JSON with the addresses. Uses Anvil's public test key; never use it anywhere else.
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const RPC = process.env.RPC ?? "http://127.0.0.1:8545";
const KEY = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";
const contracts = new URL("../../../packages/contracts/", import.meta.url).pathname;
// Keep local runs out of the real deployment records in packages/contracts/broadcast.
const scratch = mkdtempSync(join(tmpdir(), "orbit-deploy-"));
const forge = (...args: string[]) =>
  execFileSync("forge", args, {
    cwd: contracts,
    encoding: "utf8",
    env: { ...process.env, PATH: `${homedir()}/.foundry/bin:${process.env.PATH}`, FOUNDRY_BROADCAST: scratch },
  });

const find = (text: string, label: string) => text.match(new RegExp(`${label}: (0x[0-9a-fA-F]{40})`))![1];
const usdc = find(forge("create", "test/mocks/MockUSDC.sol:MockUSDC", "--rpc-url", RPC, "--private-key", KEY, "--broadcast"), "Deployed to");
const out = forge("script", "script/Deploy.s.sol", "--rpc-url", RPC, "--private-key", KEY, "--broadcast");
console.log(JSON.stringify({ usdc, factory: find(out, "OrbitCircleFactory"), verifier: find(out, "ProofVerifier") }));
