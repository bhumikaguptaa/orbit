#!/bin/sh
# Rebuild the verifier contract and the test proof. Run after changing the circuit or the registry hashing.
# Needs nargo, bb and forge.
set -e
export PATH="$HOME/.nargo/bin:$HOME/.bb:$HOME/.foundry/bin:$PATH"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

cd "$ROOT/circuits"
nargo compile
bb write_vk -b target/orbit_record.json -o target -t evm
bb write_solidity_verifier -k target/vk -o "$ROOT/packages/contracts/src/ProofVerifier.sol" -t evm
# The app proves with this compiled circuit.
python3 -c 'import json; d=json.load(open("target/orbit_record.json")); json.dump({"noir_version":d["noir_version"],"abi":d["abi"],"bytecode":d["bytecode"]}, open("../apps/web/lib/circuit.json","w"))'

cd "$ROOT/packages/contracts"
forge test --match-test test_printProofInputs -vv > "$ROOT/circuits/target/inputs.txt"
python3 - "$ROOT/circuits" <<'PY'
import re, sys
d = sys.argv[1]
t = open(d + "/target/inputs.txt").read()
one = lambda k: re.search(rf"^\s*{k} (\d+)", t, re.M).group(1)
path = re.findall(r"^\s*path (\d+)", t, re.M)
assert len(path) == 12
open(d + "/Prover.toml", "w").write(
    f'salt = "12345"\non_time = "{one("on_time")}"\nmissed = "0"\nindex = "{one("index")}"\n'
    f'path = [{", ".join(chr(34) + p + chr(34) for p in path)}]\n'
    f'root = "{one("root")}"\nmin_on_time = "2"\nchallenge = "777"\n')
PY

cd "$ROOT/circuits"
nargo execute witness
bb prove -b target/orbit_record.json -w target/witness.gz -k target/vk -o target -t evm
cp target/proof "$ROOT/packages/contracts/test/fixtures/proof.bin"
cp target/public_inputs "$ROOT/packages/contracts/test/fixtures/public_inputs.bin"
rm Prover.toml
