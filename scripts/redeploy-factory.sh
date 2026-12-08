#!/bin/sh
# Redeploys the circle factory to Base Sepolia and records the new addresses for the app and backend.
#   ./scripts/redeploy-factory.sh
# Asks for the password of the Foundry keystore "orbit-deploy". Circles from the old factory
# no longer show up in the app afterwards.
set -e
export PATH="$HOME/.foundry/bin:$PATH"
ROOT=$(cd "$(dirname "$0")/.." && pwd)
cd "$ROOT/packages/contracts"
forge script script/DeployFactory.s.sol --rpc-url https://sepolia.base.org --account orbit-deploy --broadcast --slow
python3 "$ROOT/scripts/sync-deployment.py" DeployFactory.s.sol
"$ROOT/scripts/sync-backend.sh"
