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

    def balance(self, address):
        return 1000.0

    def create_circle(self, size, amount):
        if self.broken == "create":
            raise ChainError("The operator wallet is out of test ETH.")
        self.created.append((size, amount))
        return "0x" + "c" * 40

    def join(self, circle, key):
        if self.broken == "join":
            raise ChainError("A transaction failed on chain.")
        self.joined.append(key)

    def snapshot(self, circle, members):
        return {"size": len(members), "pot": 0, "receiver": None, "lastPayout": None, "settled": 0, "people": {}}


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


def assign(api, slug, tab):
    return api.post(f"/lobbies/{slug}/assign", json={"session_id": f"session-{tab}"}).json()


def names(api, slug):
    return [s and s["name"] for s in api.get(f"/lobbies/{slug}").json()["seats"]]


def test_host_password_is_required(api):
    assert api.post("/lobbies", json={}).status_code == 401
    assert api.post("/lobbies", json={}, headers={"X-Host-Password": "nope"}).status_code == 401


def test_unknown_slug(api):
    assert api.get("/lobbies/nothing-00").status_code == 404


def test_five_get_different_users_and_the_sixth_is_told_it_is_full(api):
    slug = lobby(api)
    got = [assign(api, slug, i) for i in range(5)]
    assert {g["status"] for g in got} == {"assigned"}
    assert len({g["user"]["address"] for g in got}) == 5
    assert sorted(g["user"]["seat"] for g in got) == [1, 2, 3, 4, 5]
    assert assign(api, slug, "extra") == {"status": "full"}


def test_asking_again_returns_the_same_user(api):
    slug = lobby(api)
    assert assign(api, slug, 1)["user"] == assign(api, slug, 1)["user"]
    assert sum(n is not None for n in names(api, slug)) == 1


def test_closing_a_tab_before_start_frees_the_place_and_a_reload_gets_it_back(api):
    slug = lobby(api)
    first = assign(api, slug, 1)["user"]
    api.post("/sessions/session-1/release")
    assert names(api, slug) == [None] * 5
    again = assign(api, slug, 1)["user"]
    assert (again["name"], again["seat"]) == (first["name"], first["seat"])


def test_a_silent_tab_is_removed_before_start(api, store):
    slug = lobby(api)
    assign(api, slug, 1)
    store._assignments[0]["last_seen_at"] = (now() - timedelta(minutes=3)).isoformat()
    assert names(api, slug) == [None] * 5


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
