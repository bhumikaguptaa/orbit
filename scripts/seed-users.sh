#!/bin/sh
# Gives every wallet in users.json 1000 ORB, then writes the on-chain balances back into the file.
#   ./scripts/seed-users.sh
# Asks once for the password of the Foundry keystore "orbit-deploy", which pays the network fees.
set -e
export PATH="$HOME/.foundry/bin:$PATH"
ROOT=$(cd "$(dirname "$0")/.." && pwd)
RPC=${RPC:-https://sepolia.base.org}
SIGNER=${SIGNER:---account orbit-deploy}
DEPLOYMENT=${DEPLOYMENT:-$ROOT/packages/shared/deployment.json}
USERS_FILE=${USERS_FILE:-$ROOT/users.json}
COIN=$(python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['orbitCoin'])" "$DEPLOYMENT")
USERS=$(python3 -c "import json,sys;print(','.join(u['walletAddress'] for u in json.load(open(sys.argv[1]))))" "$USERS_FILE")
export COIN USERS
cd "$ROOT/packages/contracts"
# $SIGNER is left unquoted on purpose: it holds a flag and its value.
forge script script/SeedUsers.s.sol --rpc-url "$RPC" $SIGNER --broadcast --slow
python3 - "$USERS_FILE" "$COIN" "$RPC" <<'PY'
import json, os, subprocess, sys
path, coin, rpc = sys.argv[1:]
cast = os.path.expanduser("~/.foundry/bin/cast")
users = json.load(open(path))
for u in users:
    out = subprocess.check_output([cast, "call", coin, "balanceOf(address)(uint256)", u["walletAddress"], "--rpc-url", rpc], text=True)
    units = int(out.split()[0])
    u["walletBalance"] = units // 10**6 if units % 10**6 == 0 else units / 10**6
with open(path, "w") as f:
    json.dump(users, f, indent=2)
    f.write("\n")
print(f"Wrote balances for {len(users)} users to {path}")
PY
