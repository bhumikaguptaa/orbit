#!/bin/sh
# Deploys OrbitCoin to Base Sepolia and records its address, which is the token the app uses.
#   ./scripts/deploy-coin.sh
# Asks for the password of the Foundry keystore "orbit-deploy". Rebuild the app afterwards.
set -e
export PATH="$HOME/.foundry/bin:$PATH"
ROOT=$(cd "$(dirname "$0")/.." && pwd)
RPC=${RPC:-https://sepolia.base.org}
SIGNER=${SIGNER:---account orbit-deploy}
DEPLOYMENT=${DEPLOYMENT:-$ROOT/packages/shared/deployment.json}
[ "$(cast chain-id --rpc-url "$RPC")" = 84532 ] || { echo "Base Sepolia only"; exit 1; }
cd "$ROOT/packages/contracts"
# $SIGNER is left unquoted on purpose: it holds a flag and its value.
OUT=$(forge create src/OrbitCoin.sol:OrbitCoin --rpc-url "$RPC" $SIGNER --broadcast)
echo "$OUT"
ADDR=$(echo "$OUT" | awk '/Deployed to:/ {print $3}')
[ -n "$ADDR" ] || { echo "No address in the output. Nothing was recorded."; exit 1; }
python3 - "$DEPLOYMENT" "$ADDR" <<'PY'
import json, sys
path, address = sys.argv[1], sys.argv[2]
data = json.load(open(path))
data["orbitCoin"] = address
with open(path, "w") as f:
    json.dump(data, f, indent=2)
    f.write("\n")
PY
echo "OrbitCoin $ADDR recorded in $DEPLOYMENT"
# Publishes the source so anyone can read it. The deploy already counts if this fails.
forge verify-contract "$ADDR" src/OrbitCoin.sol:OrbitCoin --chain 84532 --verifier sourcify || echo "Source verification failed; the token still works."
