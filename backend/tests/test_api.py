"""Lobby rules, with an in-memory database and no chain."""

from datetime import timedelta

import pytest
from fastapi.testclient import TestClient

import main
from chain import ChainError
from store import MemoryStore, now

HOST = {"X-Host-Password": "secret"}


class FakeChain:
    def __init__(self):
        self.created, self.joined, self.broken = [], [], None
        self.size, self.paid, self.payments = 0, set(), []  # who has paid this month, and who paid in order

    def balance(self, address):
        return 1000.0

    orb = {}  # what each wallet really holds; anything missing holds 1000

    def orb_balances(self, addresses):
        if self.broken == "orb":
            raise ChainError("The network did not answer.")
        return {a: self.orb.get(a, 1000.0) for a in addresses}


    def create_circle(self, size, amount):
        if self.broken == "create":
            raise ChainError("The operator wallet is out of test ETH.")
        self.created.append((size, amount))
        self.size = size
        return "0x" + "c" * 40

    def join(self, circle, key):
        if self.broken == "join":
            raise ChainError("A transaction failed on chain.")
        self.joined.append(key)

    def pay(self, circle, key):
        if self.broken == "pay":
            raise ChainError("A transaction failed on chain.")
        self.paid.add(key)
        self.payments.append(key)

    def snapshot(self, circle, members):
        people = {m: {"paid": f"key-{int(m, 16)}" in self.paid} for m in members}
        return {"size": self.size, "pot": 0, "receiver": None, "lastPayout": None, "settled": 0, "people": people}


@pytest.fixture
def store():
    users = [{"id": i, "name": f"User {i}", "wallet_address": f"0x{i:040x}", "wallet_balance": 1000} for i in range(1, 21)]
    return MemoryStore(users, {u["id"]: f"key-{u['id']}" for u in users})


@pytest.fixture
def chain():
    main._snapshots.clear()
    return FakeChain()


@pytest.fixture
def api(store, chain):
    main.app.dependency_overrides = {main.get_store: lambda: store, main.get_chain: lambda: chain}
    yield TestClient(main.app)
    main.app.dependency_overrides = {}


def lobby(api):
    return api.post("/lobbies", json={"amount": 100}, headers=HOST).json()["slug"]


def assign(api, slug, tab, name=None):
    return api.post(f"/lobbies/{slug}/assign", json={"session_id": f"session-{tab}", "name": name}).json()


def names(api, slug):
    return [s and s["name"] for s in api.get(f"/lobbies/{slug}").json()["seats"]]


def test_host_password_is_required(api):
    assert api.post("/lobbies", json={}).status_code == 401
    assert api.post("/lobbies", json={}, headers={"X-Host-Password": "nope"}).status_code == 401


def test_unknown_slug(api):
    assert api.get("/lobbies/nothing-00").status_code == 404


def test_four_get_different_users_and_the_fifth_is_told_it_is_full(api):
    slug = lobby(api)
    got = [assign(api, slug, i) for i in range(4)]
    assert {g["status"] for g in got} == {"assigned"}
    assert len({g["user"]["address"] for g in got}) == 4
    assert sorted(g["user"]["seat"] for g in got) == [1, 2, 3, 4]
    assert assign(api, slug, "extra") == {"status": "full"}


def test_asking_again_returns_the_same_user(api):
    slug = lobby(api)
    assert assign(api, slug, 1)["user"] == assign(api, slug, 1)["user"]
    assert sum(n is not None for n in names(api, slug)) == 1


def test_closing_a_tab_before_start_frees_the_place_and_a_reload_gets_it_back(api):
    slug = lobby(api)
    first = assign(api, slug, 1)["user"]
    api.post("/sessions/session-1/release")
    assert names(api, slug) == [None] * 4
    again = assign(api, slug, 1)["user"]
    assert (again["name"], again["seat"]) == (first["name"], first["seat"])


def test_a_silent_tab_is_removed_before_start(api, store):
    slug = lobby(api)
    assign(api, slug, 1)
    store._assignments[0]["last_seen_at"] = (now() - timedelta(minutes=3)).isoformat()
    assert names(api, slug) == [None] * 4


def join_four(api):
    slug = lobby(api)
    for i in range(4):
        assign(api, slug, i)
    return slug


def start(api, slug):
    return api.post(f"/lobbies/{slug}/start", headers=HOST)


def test_four_are_needed_to_start(api, chain):
    slug = lobby(api)
    for i in range(3):
        assign(api, slug, i)
    assert start(api, slug).status_code == 409
    assert chain.created == []
    assert assign(api, slug, 3)["status"] == "assigned"  # still open afterwards
    assert start(api, slug).status_code == 200
    assert chain.created == [(4, 100)]
    assert len(chain.joined) == 4


def test_start_needs_only_the_host_password(api):
    slug = join_four(api)
    assert api.post(f"/lobbies/{slug}/start").status_code == 401


def test_once_started_nobody_is_removed_or_added(api, store):
    slug = join_four(api)
    start(api, slug)
    api.post("/sessions/session-0/release")
    for a in store._assignments:
        a["last_seen_at"] = (now() - timedelta(hours=1)).isoformat()
    assert sum(n is not None for n in names(api, slug)) == 4
    assert assign(api, slug, "late") == {"status": "full"}
    assert start(api, slug).status_code == 409


def test_if_the_circle_cannot_be_created_the_lobby_reopens(api, chain, store):
    slug = join_four(api)
    chain.broken = "create"
    assert start(api, slug).status_code == 502
    assert store.lobby(slug)["status"] == "open"
    api.post("/sessions/session-0/release")  # all four seats were taken; one person leaves
    assert assign(api, slug, "late")["status"] == "assigned"


def test_a_start_that_stops_partway_is_finished_by_pressing_again(api, chain, store):
    slug = join_four(api)
    chain.broken = "join"
    assert start(api, slug).status_code == 502
    assert store.lobby(slug)["status"] == "starting"
    chain.broken = None
    assert start(api, slug).status_code == 200
    assert len(chain.created) == 1  # the same circle, not a second one
    assert store.lobby(slug)["status"] == "active"


def test_a_new_lobby_retires_the_old_one(api, store):
    old = lobby(api)
    assign(api, old, 1)
    new = lobby(api)
    assert store.lobby(old)["status"] == "closed"
    assert store.all_active() == []
    assert assign(api, new, 1)["status"] == "assigned"


def test_people_choose_their_own_name(api):
    slug = lobby(api)
    assert assign(api, slug, 1, "  Priya   Rao ")["user"]["name"] == "Priya Rao"
    assert names(api, slug)[0] == "Priya Rao"
    assert assign(api, slug, 1, "Someone else")["user"]["name"] == "Priya Rao"  # asking again changes nothing
    assert assign(api, slug, 2, "x" * 50)["user"]["name"] == "x" * 20


def test_a_blank_name_falls_back_to_the_demo_user(api):
    slug = lobby(api)
    assert assign(api, slug, 1, "   ")["user"]["name"].startswith("User ")
    assert assign(api, slug, 2)["user"]["name"].startswith("User ")


def test_a_name_survives_closing_the_tab_and_coming_back(api):
    slug = lobby(api)
    assign(api, slug, 1, "Priya")
    api.post("/sessions/session-1/release")
    assert assign(api, slug, 1, "Priya")["user"]["name"] == "Priya"


def test_the_activity_list_uses_the_names_people_typed(api, store):
    slug = lobby(api)
    for i, name in enumerate(["Ann", "Bo", "Cy", "Di"]):
        assign(api, slug, i, name)
    start(api, slug)
    texts = [a["text"] for a in store.lobby(slug)["activity"]]
    assert "Ann locks a deposit and joins" in texts


def running(api, chain):
    slug = join_four(api)
    start(api, slug)
    return slug


def paid(api, slug):
    return [s["paid"] for s in api.get(f"/lobbies/{slug}").json()["seats"] if s]


def test_a_guest_can_pay_and_only_they_pay(api, chain):
    slug = running(api, chain)
    assert paid(api, slug) == [False] * 4
    response = api.post("/sessions/session-1/pay")
    assert response.status_code == 200 and response.json()["month"] == 1
    main._snapshots.clear()
    assert sum(paid(api, slug)) == 1
    assert len(chain.payments) == 1


def test_pressing_pay_twice_pays_once(api, chain):
    slug = running(api, chain)
    api.post("/sessions/session-1/pay")
    assert api.post("/sessions/session-1/pay").status_code == 200
    assert len(chain.payments) == 1


def test_paying_needs_a_running_circle(api, chain):
    slug = join_four(api)
    assert api.post("/sessions/session-1/pay").status_code == 409  # not started
    assert api.post("/sessions/nobody-at-all/pay").status_code == 409
    assert chain.payments == []


def test_nobody_pays_while_the_host_is_moving_the_month_on(api, chain, store):
    slug = running(api, chain)
    assert store.claim_busy(slug, 60)
    assert api.post("/sessions/session-1/pay").status_code == 409
    assert chain.payments == []


def test_a_failed_payment_says_so_and_can_be_tried_again(api, chain):
    slug = running(api, chain)
    chain.broken = "pay"
    assert api.post("/sessions/session-1/pay").status_code == 502
    chain.broken = None
    assert api.post("/sessions/session-1/pay").status_code == 200


def test_skipping_the_month_pays_only_for_people_who_have_not(api, chain, store, monkeypatch):
    slug = running(api, chain)
    api.post("/sessions/session-1/pay")
    main._snapshots.clear()
    chain.skip_and_settle = lambda circle: None
    api.post(f"/lobbies/{slug}/skip-month", headers=HOST)
    assert len(chain.payments) == 4 and len(set(chain.payments)) == 4  # nobody paid twice
    texts = [a["text"] for a in store.lobby(slug)["activity"]]
    assert sum("pays month 1" in t for t in texts) == 4



def test_only_wallets_with_enough_orb_are_given_out(api, chain):
    # The stored balance says 1000 for everyone, but on chain only users 19 and 20 can cover a circle.
    chain.orb = {f"0x{i:040x}": 50.0 for i in range(1, 19)}
    slug = lobby(api)
    got = [assign(api, slug, i) for i in range(3)]
    assert sorted(g["user"]["name"] for g in got if g["status"] == "assigned") == ["User 19", "User 20"]
    assert got[2] == {"status": "full"}


def test_the_amount_decides_how_much_is_enough(api, chain):
    chain.orb = {f"0x{i:040x}": 400.0 for i in range(1, 21)}  # enough for 50 a month (350), not for 100 (700)
    assert assign(api, api.post("/lobbies", json={"amount": 100}, headers=HOST).json()["slug"], 1) == {"status": "full"}
    assert assign(api, api.post("/lobbies", json={"amount": 50}, headers=HOST).json()["slug"], 1)["status"] == "assigned"


def test_if_balances_cannot_be_read_the_stored_ones_are_used(api, chain):
    chain.broken = "orb"
    assert assign(api, lobby(api), 1)["status"] == "assigned"
