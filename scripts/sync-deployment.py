#!/usr/bin/env python3
"""Copies the addresses of the last real deploy into packages/shared/deployment.json."""
import json, os, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CAST = os.path.expanduser("~/.foundry/bin/cast")
RPC = os.environ.get("RPC", "https://sepolia.base.org")
BROADCAST = os.environ.get("BROADCAST", os.path.join(ROOT, "packages/contracts/broadcast"))
SCRIPT = sys.argv[1] if len(sys.argv) > 1 else "Deploy.s.sol"  # or DeployFactory.s.sol
run = json.load(open(os.path.join(BROADCAST, SCRIPT, "84532/run-latest.json")))
previous = json.load(open(os.path.join(ROOT, "packages/shared/deployment.json")))
made = {t["contractName"]: t for t in run["transactions"] if t.get("contractName")}


def call(to, signature):
    out = subprocess.check_output([CAST, "call", to, signature, "--rpc-url", RPC], text=True)
    return out.split()[0]


factory = made["OrbitCircleFactory"]["contractAddress"]
factory = subprocess.check_output([CAST, "to-check-sum-address", factory], text=True).strip()
randomizer = call(factory, "randomizer()(address)")
data = {
    "chainId": 84532,
    "factory": factory,
    "registry": call(factory, "registry()(address)"),
    "randomizer": randomizer,
    "verifier": subprocess.check_output([CAST, "to-check-sum-address", made["HonkVerifier"]["contractAddress"]], text=True).strip()
    if "HonkVerifier" in made
    else previous["verifier"],
    "factoryTx": made["OrbitCircleFactory"]["hash"],
    "vrfSubscriptionId": call(randomizer, "subscriptionId()(uint256)"),
}
path = os.path.join(ROOT, "packages/shared/deployment.json")
data["orbitCoin"] = previous.get("orbitCoin", "")
with open(path, "w") as f:
    json.dump(data, f, indent=2)
    f.write("\n")
readme = os.path.join(ROOT, "README.md")
text = open(readme).read()
table = "<!-- addresses -->\n\n| Contract | Address |\n|---|---|\n" + "".join(
    f"| {label} | [`{data[key]}`](https://repo.sourcify.dev/84532/{data[key]}) |\n"
    for label, key in [("Factory", "factory"), ("Record registry", "registry"), ("Randomizer", "randomizer"), ("Proof verifier", "verifier")]
) + "<!-- /addresses -->"
start = text.index("<!-- addresses -->")
end = text.index("<!-- /addresses -->") + len("<!-- /addresses -->") if "<!-- /addresses -->" in text else start + len("<!-- addresses -->")
open(readme, "w").write(text[:start] + table + text[end:])
print(json.dumps(data, indent=2))
