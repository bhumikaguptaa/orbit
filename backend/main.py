"""Orbit demo backend: lobbies, tab assignments, and running a circle for the demo users."""

import hmac
import json
import os
import secrets
import time
from datetime import datetime, timedelta
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from chain import Chain, ChainError
from store import SupabaseStore, now

HERE = Path(__file__).parent
load_dotenv(HERE / ".env")

MAX_SEATS = 4  # the demo circle is four people over four months
MIN_TO_START = 4  # the contract's minimum
STALE_AFTER = timedelta(minutes=2)
BUSY_SECONDS = 280
WORDS = ["maple", "river", "comet", "cedar", "ember", "lotus", "orbit", "pearl", "tiger", "amber"]

app = FastAPI(title="Orbit demo backend")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:3000").split(",")],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "X-Host-Password"],
)


@lru_cache
def get_store():
    return SupabaseStore(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SERVICE_ROLE_KEY"])


@lru_cache
def get_chain():
    deployment = json.loads((HERE / "deployment.json").read_text())
    return Chain(
        os.getenv("RPC_URL", "https://sepolia.base.org"),
        os.getenv("OPERATOR_PRIVATE_KEY"),
        os.getenv("FACTORY_ADDRESS") or deployment["factory"],
        os.getenv("TOKEN_ADDRESS") or deployment["orbitCoin"],
    )


def host_only(x_host_password: str = Header(default="")):
    expected = os.getenv("HOST_PASSWORD", "")
    if not expected or not hmac.compare_digest(x_host_password.encode(), expected.encode()):
        raise HTTPException(401, "Wrong host password.")


class NewLobby(BaseModel):
    amount: int = Field(100, ge=1, le=100)  # 100 is the most 1000 ORB can cover for four people


class Tab(BaseModel):
    session_id: str = Field(min_length=8, max_length=64)


class Join(Tab):
    name: str | None = Field(None, max_length=60)


NAME_LENGTH = 20


def clean_name(text: str | None) -> str | None:
    """What a person typed, tidied: one line of printable characters, at most 20 of them."""
    text = " ".join("".join(c for c in (text or "") if c.isprintable()).split())[:NAME_LENGTH].strip()
    return text or None


def find_lobby(store, slug: str) -> dict:
    lobby = store.lobby(slug.strip().lower())
    if not lobby:
        raise HTTPException(404, "No circle has that slug.")
    return lobby


def release_stale(store) -> None:
    """A tab that has been silent for two minutes counts as closed, but only before its circle starts."""
    open_slugs = {x["slug"] for x in store.lobbies_with_status("open")}
    cutoff = now() - STALE_AFTER
    store.release([
        a["id"] for a in store.all_active()
        if a["lobby_slug"] in open_slugs and datetime.fromisoformat(a["last_seen_at"]) < cutoff
    ])


def person(assignment: dict, users: dict, you: str | None) -> dict:
    user = users[assignment["user_id"]]
    return {
        "seat": assignment["seat"], "name": assignment.get("display_name") or user["name"], "address": user["wallet_address"],
        "balance": float(user["wallet_balance"]), "you": assignment["session_id"] == you,
        "joined": False, "paid": False, "deposit": 0, "claimed": False,
    }


def with_enough_orb(chain, users: list[dict], need: float) -> list[dict]:
    """Only wallets that really hold enough ORB for the whole circle, so none needs topping up.
    The stored balance can be out of date, so this asks the chain; if it does not answer, the stored one stands."""
    if not users:
        return users
    try:
        held = chain.orb_balances([u["wallet_address"] for u in users])
    except Exception:
        return users
    return [u for u in users if held.get(u["wallet_address"], 0) >= need]


_snapshots: dict[str, tuple[float, dict]] = {}


def snapshot(chain, address: str, members: list[str]) -> dict:
    """Every screen polls every two seconds; share one chain read between them."""
    cached = _snapshots.get(address)
    if cached and time.monotonic() - cached[0] < 1.5:
        return cached[1]
    result = chain.snapshot(address, members)
    _snapshots[address] = (time.monotonic(), result)
    return result


@app.get("/")
def health():
    return {"ok": True}


@app.post("/lobbies", dependencies=[Depends(host_only)])
def create_lobby(body: NewLobby, store=Depends(get_store)):
    # The demo runs one circle at a time: retire older ones and free their users.
    for old in store.lobbies_with_status("open", "starting", "active", "completed"):
        store.update_lobby(old["slug"], status="closed")
        store.release([a["id"] for a in store.active(old["slug"])])
    for _ in range(20):
        slug = f"{secrets.choice(WORDS)}-{secrets.randbelow(90) + 10}"
        if store.create_lobby(slug, body.amount):
            return {"slug": slug}
    raise HTTPException(503, "Could not pick a free slug. Try again.")


@app.get("/lobbies/{slug}")
def read_lobby(slug: str, session_id: str | None = None, store=Depends(get_store), chain=Depends(get_chain)):
    release_stale(store)
    lobby = find_lobby(store, slug)
    users = {u["id"]: u for u in store.users()}
    people = [person(a, users, session_id) for a in store.active(lobby["slug"])]
    view = {
        "slug": lobby["slug"], "amount": lobby["amount"], "status": lobby["status"],
        "circle": lobby["contract_address"], "activity": lobby["activity"],
        "size": len(people), "pot": 0, "month": 0, "receiver": None, "lastPayout": None,
    }
    if lobby["contract_address"] and lobby["status"] != "closed":
        state = snapshot(chain, lobby["contract_address"], [p["address"] for p in people])
        for p in people:
            p.update(state["people"].get(p["address"], {}))
        view.update(
            size=state["size"], pot=state["pot"], receiver=state["receiver"], lastPayout=state["lastPayout"],
            month=state["settled"],  # months completed
        )
    view["seats"] = [next((p for p in people if p["seat"] == n), None) for n in range(1, MAX_SEATS + 1)]
    return view


@app.post("/lobbies/{slug}/assign")
def assign(slug: str, body: Join, store=Depends(get_store), chain=Depends(get_chain)):
    release_stale(store)
    lobby = find_lobby(store, slug)
    slug = lobby["slug"]
    for _ in range(10):  # retried when two people grab the same seat or user at once
        lobby = store.lobby(slug)
        active = store.active(slug)
        mine = next((a for a in active if a["session_id"] == body.session_id), None)
        if mine:
            store.touch([mine["id"]])
            users = {u["id"]: u for u in store.users()}
            return {"status": "assigned", "user": person(mine, users, body.session_id)}
        if lobby["status"] != "open" or len(active) >= MAX_SEATS:
            return {"status": "full"}

        taken = {a["user_id"] for a in store.all_active()}
        # Largest possible deposit (three months) plus four monthly payments.
        need = lobby["amount"] * (2 * MAX_SEATS - 1)
        free = [u for u in store.users() if u["id"] not in taken and float(u["wallet_balance"]) >= need]
        free = with_enough_orb(chain, free, need)
        if not free:
            return {"status": "full"}
        # A reloaded tab gets the same user back if nobody else has it.
        before = store.previous(slug, body.session_id)
        user = next((u for u in free if before and u["id"] == before["user_id"]), None) or secrets.choice(free)
        seats = {a["seat"] for a in active}
        seat = before["seat"] if before and before["seat"] not in seats else min(set(range(1, MAX_SEATS + 1)) - seats)
        if store.insert_assignment(slug, user["id"], body.session_id, seat, clean_name(body.name)):
            if store.lobby(slug)["status"] != "open":  # the host locked the lobby meanwhile
                store.release([a["id"] for a in store.by_session(body.session_id)])
                return {"status": "full"}
            try:
                store.set_balance(user["id"], chain.balance(user["wallet_address"]))
            except Exception:
                pass  # the stored balance is shown until the network answers
    raise HTTPException(503, "Busy. Try again.")


@app.post("/sessions/{session_id}/heartbeat")
def heartbeat(session_id: str, store=Depends(get_store)):
    mine = store.by_session(session_id)
    store.touch([a["id"] for a in mine])
    return {"assigned": bool(mine)}


@app.post("/sessions/{session_id}/release")
def release(session_id: str, store=Depends(get_store)):
    # Once a circle is starting or running, nobody is removed.
    open_slugs = {x["slug"] for x in store.lobbies_with_status("open")}
    store.release([a["id"] for a in store.by_session(session_id) if a["lobby_slug"] in open_slugs])
    return {"ok": True}


def run_steps(store, slug: str, steps: list[tuple]) -> None:
    """Runs transactions one by one, publishing each as waiting, done or failed."""
    log = list(store.lobby(slug)["activity"])
    for text, action in steps:
        log = (log + [{"text": text, "state": "waiting"}])[-12:]
        store.update_lobby(slug, activity=log)
        try:
            action()
        except Exception as e:
            log[-1] = {"text": text, "state": "failed"}
            store.update_lobby(slug, activity=log)
            reason = str(e) if isinstance(e, ChainError) else "The network refused a transaction."
            raise HTTPException(502, f"{reason} Press the button again to finish.") from e
        log[-1] = {"text": text, "state": "done"}
        store.update_lobby(slug, activity=log)


def members_of(store, slug: str) -> list[dict]:
    users = {u["id"]: u for u in store.users()}
    # In the order they were assigned, under the name each person typed.
    return [{**users[a["user_id"]], "name": a.get("display_name") or users[a["user_id"]]["name"]} for a in store.active(slug)]


def refresh_balances(store, chain, members: list[dict]) -> None:
    for u in members:
        store.set_balance(u["id"], chain.balance(u["wallet_address"]))


def exclusively(store, slug: str, work) -> None:
    if not store.claim_busy(slug, BUSY_SECONDS):
        raise HTTPException(409, "Already working on it.")
    try:
        work()
    finally:
        store.update_lobby(slug, busy_until=None)


@app.post("/lobbies/{slug}/start", dependencies=[Depends(host_only)])
def start(slug: str, store=Depends(get_store), chain=Depends(get_chain)):
    """Freezes who is in, creates a circle of that size and joins everyone. Press again if it stops partway."""
    release_stale(store)
    slug = find_lobby(store, slug)["slug"]

    def work():
        lobby = store.lobby(slug)
        if lobby["status"] == "open":
            store.transition(slug, "open", "starting")  # from here nobody is added or removed
        elif lobby["status"] != "starting":
            raise HTTPException(409, "This circle has already started.")
        members = members_of(store, slug)
        address = lobby["contract_address"]

        if not address:

            def reopen():
                store.touch([a["id"] for a in store.active(slug)])
                store.transition(slug, "starting", "open")

            if len(members) < MIN_TO_START:
                reopen()
                raise HTTPException(409, f"At least {MIN_TO_START} people are needed to start.")

            def create():
                nonlocal address
                address = chain.create_circle(len(members), lobby["amount"])
                store.update_lobby(slug, contract_address=address)

            try:
                run_steps(store, slug, [("The circle is created", create)])
            except HTTPException:
                reopen()  # nothing exists yet, so let people come and go again
                raise

        run_steps(store, slug, [
            (f"{u['name']} locks a deposit and joins", lambda u=u: chain.join(address, store.private_key(u["id"])))
            for u in members
        ])
        refresh_balances(store, chain, members)
        store.transition(slug, "starting", "active")

    exclusively(store, slug, work)
    return {"ok": True}


@app.post("/lobbies/{slug}/skip-month", dependencies=[Depends(host_only)])
def skip_month(slug: str, store=Depends(get_store), chain=Depends(get_chain)):
    lobby = find_lobby(store, slug)
    slug = lobby["slug"]
    if lobby["status"] != "active":
        raise HTTPException(409, "The circle is not running.")
    members = members_of(store, slug)
    address = lobby["contract_address"]

    def work():
        state = chain.snapshot(address, [u["wallet_address"] for u in members])
        done, size = state["settled"], state["size"]
        if done < size:
            month = done + 1
            # Nobody can skip a payment: anyone who has not clicked Pay is paid for here.
            unpaid = [u for u in members if not state["people"].get(u["wallet_address"], {}).get("paid")]
            run_steps(store, slug, [
                (f"{u['name']} pays month {month}", lambda u=u: chain.pay(address, store.private_key(u["id"])))
                for u in unpaid
            ] + [(f"Month {month} passes and the pot is paid out", lambda: chain.skip_and_settle(address))])
            done = month
        if done == size:
            run_steps(store, slug, [
                (f"{u['name']} gets their deposit back", lambda u=u: chain.claim(address, store.private_key(u["id"])))
                for u in members
            ])
            store.transition(slug, "active", "completed")
        refresh_balances(store, chain, members)
        _snapshots.pop(address, None)

    exclusively(store, slug, work)
    return {"ok": True}


@app.post("/sessions/{session_id}/pay")
def pay(session_id: str, store=Depends(get_store), chain=Depends(get_chain)):
    """A guest pressing Pay: this month's contribution leaves their wallet and goes into the pot."""
    mine = store.by_session(session_id)
    lobby = next((l for l in (store.lobby(a["lobby_slug"]) for a in mine) if l and l["status"] == "active"), None)
    if not lobby:
        raise HTTPException(409, "There is no running circle to pay into.")
    slug, address = lobby["slug"], lobby["contract_address"]
    assignment = next(a for a in mine if a["lobby_slug"] == slug)
    busy = lobby["busy_until"]
    if busy and datetime.fromisoformat(busy) > now():
        raise HTTPException(409, "The host is moving the month on. Try again in a moment.")

    user = next(u for u in members_of(store, slug) if u["id"] == assignment["user_id"])
    state = chain.snapshot(address, [user["wallet_address"]])
    if state["settled"] >= state["size"]:
        raise HTTPException(409, "Every month has been paid.")
    month = state["settled"] + 1
    if state["people"][user["wallet_address"]]["paid"]:
        return {"ok": True, "month": month}  # pressed twice; nothing more to do
    try:
        chain.pay(address, store.private_key(user["id"]))
    except Exception as e:
        reason = str(e) if isinstance(e, ChainError) else "The network refused the payment."
        raise HTTPException(502, f"{reason} Press Pay again.") from e
    # One line in the activity list. Several people can pay at once, so add it in a single step.
    log = list(store.lobby(slug)["activity"])
    store.update_lobby(slug, activity=(log + [{"text": f"{user['name']} pays month {month}", "state": "done"}])[-12:])
    store.set_balance(user["id"], chain.balance(user["wallet_address"]))
    _snapshots.pop(address, None)
    return {"ok": True, "month": month}
