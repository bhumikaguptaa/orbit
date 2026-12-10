"""Everything the backend does on Base Sepolia. The operator wallet pays; each user's key signs for that user."""

import json
import threading
import time
from pathlib import Path

from eth_abi import decode
from eth_account import Account
from web3 import Web3
from web3.logs import DISCARD

HERE = Path(__file__).parent
CHAIN_ID = 84532
UNIT = 10**6  # OrbitCoin has 6 decimals
MONTH = 30 * 24 * 3600
FULL_COLLATERAL_BPS = 10_000
MULTICALL3 = "0xcA11bde05977b3631167028862bE2a173976CA11"
MULTICALL_ABI = [{
    "type": "function", "name": "aggregate3", "stateMutability": "view",
    "inputs": [{"name": "calls", "type": "tuple[]", "components": [
        {"name": "target", "type": "address"}, {"name": "allowFailure", "type": "bool"}, {"name": "callData", "type": "bytes"}]}],
    "outputs": [{"name": "results", "type": "tuple[]", "components": [
        {"name": "success", "type": "bool"}, {"name": "returnData", "type": "bytes"}]}],
}]


def load_abi(name: str) -> list:
    return json.loads((HERE / "abi" / f"{name}.json").read_text())


class ChainError(Exception):
    pass


class Chain:
    def __init__(self, rpc_url: str, operator_key: str | None, factory: str, coin: str):
        self.w3 = Web3(Web3.HTTPProvider(rpc_url, request_kwargs={"timeout": 30}))
        self.operator = Account.from_key(operator_key) if operator_key else None
        self.coin_address = Web3.to_checksum_address(coin)
        self.coin = self.w3.eth.contract(address=self.coin_address, abi=load_abi("OrbitCoin"))
        self.factory_address = Web3.to_checksum_address(factory)
        self.factory = self.w3.eth.contract(address=self.factory_address, abi=load_abi("OrbitCircleFactory"))
        self.circle_abi = load_abi("OrbitCircle")
        self._nonces: dict[str, int] = {}
        self._operator_lock = threading.Lock()  # people can pay at the same moment; the operator's nonces must not clash

    def circle(self, address: str):
        return self.w3.eth.contract(address=Web3.to_checksum_address(address), abi=self.circle_abi)

    # ---- reading ----

    def balance(self, address: str) -> float:
        return self.coin.functions.balanceOf(Web3.to_checksum_address(address)).call() / UNIT

    def _multicall(self, calls: list[tuple]) -> list[tuple]:
        """calls: (contract, function name, args). One request instead of dozens."""
        encoded = [(c.address, False, c.encode_abi(fn, args=args)) for c, fn, args in calls]
        results = self.w3.eth.contract(address=MULTICALL3, abi=MULTICALL_ABI).functions.aggregate3(encoded).call()
        out = []
        for (contract, fn, _), (_, data) in zip(calls, results):
            outputs = next(i for i in contract.abi if i.get("name") == fn and i["type"] == "function")["outputs"]
            out.append(decode([o["type"] for o in outputs], data))
        return out

    def orb_balances(self, addresses: list[str]) -> dict[str, float]:
        """What each wallet really holds in ORB, in one request."""
        found = self._multicall([(self.coin, "balanceOf", [Web3.to_checksum_address(a)]) for a in addresses])
        return {a: r[0] / UNIT for a, r in zip(addresses, found)}

    def snapshot(self, circle_address: str, members: list[str]) -> dict:
        c = self.circle(circle_address)
        members = [Web3.to_checksum_address(m) for m in members]
        head = self._multicall([
            (c, "startTime", []), (c, "settledRounds", []), (c, "memberCount", []),
            (self.coin, "balanceOf", [c.address]),
        ])
        start, settled, size, pot = (r[0] for r in head)
        month = min(settled + 1, size)
        calls = [(c, "recipientAt", [month])]
        if settled:
            calls.append((c, "roundResult", [settled]))
        for m in members:
            calls += [(self.coin, "balanceOf", [m]), (c, "memberInfo", [m]), (c, "paid", [month, m])]
        rest = self._multicall(calls)
        receiver = Web3.to_checksum_address(rest.pop(0)[0])
        last = None
        if settled:
            recipient, paid_out, *_ = rest.pop(0)
            last = {"address": Web3.to_checksum_address(recipient), "amount": paid_out / UNIT}
        people = {}
        for i, m in enumerate(members):
            (balance,), info, (paid,) = rest[i * 3 : i * 3 + 3]
            seat, _, _, _, _, claimed, collateral, _ = info
            people[m] = {
                "balance": balance / UNIT, "joined": seat != 0, "deposit": collateral / UNIT,
                "paid": paid and settled < size, "claimed": claimed,
            }
        return {
            "started": start != 0, "settled": settled, "size": size, "pot": pot / UNIT,
            "receiver": receiver if int(receiver, 16) else None, "lastPayout": last, "people": people,
        }

    # ---- writing ----

    def _operator(self):
        if not self.operator:
            raise ChainError("OPERATOR_PRIVATE_KEY is not set on the backend.")
        return self.operator

    def _retry(self, action, attempts: int = 5):
        # A public RPC can lag a block behind the receipt it just gave us.
        for attempt in range(attempts):
            try:
                return action()
            except Exception:
                if attempt == attempts - 1:
                    raise
                time.sleep(1.5)

    def _fees(self) -> dict:
        base = self.w3.eth.get_block("latest")["baseFeePerGas"]
        tip = self.w3.eth.max_priority_fee
        return {"maxFeePerGas": base * 2 + tip, "maxPriorityFeePerGas": tip}

    def _send(self, account, tx: dict):
        if self.operator and account.address == self.operator.address:
            with self._operator_lock:
                return self._send_now(account, tx)
        return self._send_now(account, tx)

    def _send_now(self, account, tx: dict):
        nonce = max(self.w3.eth.get_transaction_count(account.address, "pending"), self._nonces.get(account.address, 0))
        signed = account.sign_transaction({**tx, "nonce": nonce, "chainId": CHAIN_ID})
        receipt = self.w3.eth.wait_for_transaction_receipt(self.w3.eth.send_raw_transaction(signed.raw_transaction), timeout=90)
        self._nonces[account.address] = nonce + 1
        if receipt["status"] != 1:
            raise ChainError("A transaction failed on chain.")
        return receipt

    def _transact(self, account, call):
        """Sends a contract call as `account`, first topping up its test ETH from the operator if needed."""
        gas = self._retry(lambda: call.estimate_gas({"from": account.address})) * 13 // 10
        fees = self._fees()
        need = gas * fees["maxFeePerGas"]
        operator = self._operator()
        if account.address != operator.address:
            have = self.w3.eth.get_balance(account.address)
            if have < need * 3 // 2:  # margin for the layer-2 data fee
                value = need * 3 - have
                if self.w3.eth.get_balance(operator.address) < value + 21_000 * fees["maxFeePerGas"]:
                    raise ChainError("The operator wallet is out of test ETH.")
                self._send(operator, {"to": account.address, "value": value, "gas": 21_000, **fees})
                self._retry(lambda: self._require(self.w3.eth.get_balance(account.address) >= need))
        tx = call.build_transaction({"from": account.address, "gas": gas, "nonce": 0, "chainId": CHAIN_ID, **fees})
        return self._send(account, dict(tx))

    @staticmethod
    def _require(condition: bool) -> None:
        if not condition:
            raise ChainError("The network has not caught up yet. Try again.")

    def create_circle(self, size: int, amount: int) -> str:
        """A monthly, fixed-order demo circle with full deposits, created and paid for by the operator."""
        params = (self.coin_address, amount * UNIT, size, MONTH, 0, 0, FULL_COLLATERAL_BPS)
        receipt = self._transact(self._operator(), self.factory.functions.createCircle(params))
        created = self.factory.events.CircleCreated().process_receipt(receipt, errors=DISCARD)
        address = created[0]["args"]["circle"]
        self._retry(lambda: self.circle(address).functions.memberCount().call())  # visible before anyone joins
        return address

    def join(self, circle_address: str, key: str) -> None:
        user = Account.from_key(key)
        c = self.circle(circle_address)
        if c.functions.memberInfo(user.address).call()[0] != 0:
            return
        deposit = c.functions.collateralFor(c.functions.membersLength().call() + 1).call()
        # One approval covers the deposit and every monthly payment.
        total = deposit + c.functions.contribution().call() * c.functions.memberCount().call()
        if self.coin.functions.allowance(user.address, c.address).call() < total:
            self._transact(user, self.coin.functions.approve(c.address, total))
        self._transact(user, c.functions.join())

    def pay(self, circle_address: str, key: str) -> None:
        user = Account.from_key(key)
        c = self.circle(circle_address)
        month = c.functions.settledRounds().call() + 1
        if not c.functions.paid(month, user.address).call():
            self._transact(user, c.functions.contribute())

    def skip_and_settle(self, circle_address: str) -> None:
        c = self.circle(circle_address)
        month = c.functions.settledRounds().call() + 1
        due = c.functions.deadline(month).call() + c.functions.gracePeriod().call()
        if c.functions.clock().call() < due:
            self._transact(self._operator(), c.functions.skipMonth())
        self._transact(self._operator(), c.functions.settleRound())

    def claim(self, circle_address: str, key: str) -> None:
        user = Account.from_key(key)
        c = self.circle(circle_address)
        if not c.functions.memberInfo(user.address).call()[5]:
            self._transact(user, c.functions.claimCollateral())
