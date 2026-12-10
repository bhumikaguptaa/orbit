"""A whole demo circle against real contracts on a local chain (Anvil). Skipped without Foundry."""

import json
import os
import shutil
import subprocess
import time
from pathlib import Path

import pytest
from eth_account import Account
from fastapi.testclient import TestClient

import main
from chain import MONTH, MULTICALL3, UNIT, Chain
from store import MemoryStore

ROOT = Path(__file__).parents[2]
CONTRACTS = ROOT / "packages/contracts"
FOUNDRY = Path.home() / ".foundry/bin"
RPC = "http://127.0.0.1:8598"
KEY = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"  # Anvil's public test key
HOST = {"X-Host-Password": "secret"}

pytestmark = pytest.mark.skipif(not (FOUNDRY / "anvil").exists() and not shutil.which("anvil"), reason="needs Foundry")


def run(*args, **env):
    path = f"{FOUNDRY}{os.pathsep}{os.environ['PATH']}"
    return subprocess.run(args, cwd=CONTRACTS, check=True, capture_output=True, text=True, env={**os.environ, "PATH": path, **env}).stdout


@pytest.fixture(scope="module")
def local(tmp_path_factory):
    anvil = shutil.which("anvil") or str(FOUNDRY / "anvil")
    node = subprocess.Popen([anvil, "--chain-id", "84532", "--port", "8598", "--silent"])
    try:
        time.sleep(2)
        cast = shutil.which("cast") or str(FOUNDRY / "cast")
        forge = shutil.which("forge") or str(FOUNDRY / "forge")
        # Base Sepolia has Multicall3 already; a fresh local chain needs it copied in.
        code = run(cast, "code", MULTICALL3, "--rpc-url", "https://sepolia.base.org").strip()
        run(cast, "rpc", "anvil_setCode", MULTICALL3, code, "--rpc-url", RPC)
        out = run(forge, "create", "src/OrbitCoin.sol:OrbitCoin", "--rpc-url", RPC, "--private-key", KEY, "--broadcast")
        coin = out.split("Deployed to: ")[1].split()[0]
        operator = Account.from_key(KEY).address
        out = run(
            forge, "script", "script/DeployFactory.s.sol", "--rpc-url", RPC, "--private-key", KEY, "--broadcast",
            OPERATOR=operator, FOUNDRY_BROADCAST=str(tmp_path_factory.mktemp("broadcast")),
        )
        factory = out.split("OrbitCircleFactory: ")[1].split()[0]
        yield Chain(RPC, KEY, factory, coin)
    finally:
        node.terminate()


def test_start_four_months_and_deposits_returned(local):
    chain = local
    accounts = [Account.create() for _ in range(4)]
    users = [{"id": i + 1, "name": f"U{i}", "wallet_address": a.address, "wallet_balance": 1000} for i, a in enumerate(accounts)]
    store = MemoryStore(users, {i + 1: a.key.to_0x_hex() for i, a in enumerate(accounts)})
    for a in accounts:  # they start with ORB and no ETH, like the demo users
        chain._transact(chain.operator, chain.coin.functions.mint(a.address, 1000 * UNIT))
    main.app.dependency_overrides = {main.get_store: lambda: store, main.get_chain: lambda: chain}
    main._snapshots.clear()
    api = TestClient(main.app)

    slug = api.post("/lobbies", json={"amount": 100}, headers=HOST).json()["slug"]
    for i in range(4):
        assert api.post(f"/lobbies/{slug}/assign", json={"session_id": f"session-{i}"}).json()["status"] == "assigned"

    response = api.post(f"/lobbies/{slug}/start", headers=HOST)
    assert response.status_code == 200, response.text
    main._snapshots.clear()
    view = api.get(f"/lobbies/{slug}").json()
    assert view["status"] == "active"
    assert view["pot"] == 300 + 200 + 200 + 300
    assert all(s["joined"] for s in view["seats"])

    receivers = []
    for month in range(1, 5):
        if month % 2:  # one guest pays with their own button; the host's skip pays for the rest
            assert api.post("/sessions/session-3/pay").status_code == 200
            main._snapshots.clear()
            assert sum(seat["paid"] for seat in api.get(f"/lobbies/{slug}").json()["seats"]) == 1
        response = api.post(f"/lobbies/{slug}/skip-month", headers=HOST)
        assert response.status_code == 200, response.text
        view = api.get(f"/lobbies/{slug}").json()
        assert view["month"] == month
        assert view["lastPayout"]["amount"] == 400
        receivers.append(view["lastPayout"]["address"])

    assert len(set(receivers)) == 4
    assert view["status"] == "completed"
    assert view["pot"] == 0
    assert [s["balance"] for s in view["seats"]] == [1000] * 4
    assert all(a["state"] == "done" for a in view["activity"])
    main.app.dependency_overrides = {}



def test_orb_balances_are_read_in_one_request(local):
    funded, empty = Account.create().address, Account.create().address
    local._transact(local.operator, local.coin.functions.mint(funded, 750 * UNIT))
    assert local.orb_balances([funded, empty]) == {funded: 750.0, empty: 0.0}
