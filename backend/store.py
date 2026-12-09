"""Where lobbies, users and tab assignments live: Supabase, or memory for tests."""

import itertools
from datetime import datetime, timedelta, timezone


def now() -> datetime:
    return datetime.now(timezone.utc)


class SupabaseStore:
    def __init__(self, url: str, service_key: str):
        from supabase import create_client

        self.db = create_client(url, service_key)

    def _table(self, name):
        return self.db.table(name)

    # users
    def users(self) -> list[dict]:
        return self._table("users").select("*").order("id").execute().data

    def set_balance(self, user_id: int, balance: float) -> None:
        self._table("users").update({"wallet_balance": balance}).eq("id", user_id).execute()

    def private_key(self, user_id: int) -> str:
        return self._table("user_keys").select("private_key").eq("user_id", user_id).single().execute().data["private_key"]

    # lobbies
    def create_lobby(self, slug: str, amount: int) -> bool:
        from postgrest.exceptions import APIError

        try:
            self._table("lobbies").insert({"slug": slug, "amount": amount}).execute()
            return True
        except APIError as e:
            if e.code == "23505":  # slug taken
                return False
            raise

    def lobby(self, slug: str) -> dict | None:
        rows = self._table("lobbies").select("*").eq("slug", slug).execute().data
        return rows[0] if rows else None

    def lobbies_with_status(self, *statuses: str) -> list[dict]:
        return self._table("lobbies").select("*").in_("status", list(statuses)).execute().data

    def update_lobby(self, slug: str, **fields) -> None:
        self._table("lobbies").update(fields).eq("slug", slug).execute()

    def transition(self, slug: str, source: str, target: str) -> bool:
        return bool(self._table("lobbies").update({"status": target}).eq("slug", slug).eq("status", source).execute().data)

    def claim_busy(self, slug: str, seconds: int) -> bool:
        until = (now() + timedelta(seconds=seconds)).isoformat()
        stamp = now().strftime("%Y-%m-%dT%H:%M:%SZ")
        query = self._table("lobbies").update({"busy_until": until}).eq("slug", slug)
        return bool(query.or_(f"busy_until.is.null,busy_until.lt.{stamp}").execute().data)

    # assignments
    def active(self, slug: str) -> list[dict]:
        query = self._table("assignments").select("*").eq("lobby_slug", slug).is_("released_at", "null")
        return query.order("assigned_at").order("id").execute().data

    def all_active(self) -> list[dict]:
        return self._table("assignments").select("*").is_("released_at", "null").execute().data

    def previous(self, slug: str, session_id: str) -> dict | None:
        query = self._table("assignments").select("*").eq("lobby_slug", slug).eq("session_id", session_id)
        rows = query.order("id", desc=True).limit(1).execute().data
        return rows[0] if rows else None

    def insert_assignment(self, slug: str, user_id: int, session_id: str, seat: int, display_name: str | None = None) -> bool:
        from postgrest.exceptions import APIError

        row = {"lobby_slug": slug, "user_id": user_id, "session_id": session_id, "seat": seat, "display_name": display_name}
        try:
            self._table("assignments").insert(row).execute()
            return True
        except APIError as e:
            if e.code == "23505":  # someone else took the seat or the user first
                return False
            raise

    def by_session(self, session_id: str) -> list[dict]:
        return self._table("assignments").select("*").eq("session_id", session_id).is_("released_at", "null").execute().data

    def touch(self, ids: list[int]) -> None:
        if ids:
            self._table("assignments").update({"last_seen_at": now().isoformat()}).in_("id", ids).execute()

    def release(self, ids: list[int]) -> None:
        if ids:
            self._table("assignments").update({"released_at": now().isoformat()}).in_("id", ids).execute()


class MemoryStore:
    """Same behaviour as the database, including its uniqueness rules."""

    def __init__(self, users: list[dict], keys: dict[int, str] | None = None):
        self._users = {u["id"]: dict(u) for u in users}
        self._keys = keys or {}
        self._lobbies: dict[str, dict] = {}
        self._assignments: list[dict] = []
        self._ids = itertools.count(1)

    def users(self):
        return [dict(u) for u in self._users.values()]

    def set_balance(self, user_id, balance):
        self._users[user_id]["wallet_balance"] = balance

    def private_key(self, user_id):
        return self._keys[user_id]

    def create_lobby(self, slug, amount):
        if slug in self._lobbies:
            return False
        self._lobbies[slug] = {
            "slug": slug, "amount": amount, "status": "open", "contract_address": None,
            "activity": [], "busy_until": None,
        }
        return True

    def lobby(self, slug):
        row = self._lobbies.get(slug)
        return dict(row) if row else None

    def lobbies_with_status(self, *statuses):
        return [dict(x) for x in self._lobbies.values() if x["status"] in statuses]

    def update_lobby(self, slug, **fields):
        self._lobbies[slug].update(fields)

    def transition(self, slug, source, target):
        if self._lobbies[slug]["status"] != source:
            return False
        self._lobbies[slug]["status"] = target
        return True

    def claim_busy(self, slug, seconds):
        until = self._lobbies[slug]["busy_until"]
        if until and datetime.fromisoformat(until) > now():
            return False
        self._lobbies[slug]["busy_until"] = (now() + timedelta(seconds=seconds)).isoformat()
        return True

    def all_active(self):
        return [dict(a) for a in self._assignments if a["released_at"] is None]

    def active(self, slug):
        return [a for a in self.all_active() if a["lobby_slug"] == slug]

    def previous(self, slug, session_id):
        rows = [a for a in self._assignments if a["lobby_slug"] == slug and a["session_id"] == session_id]
        return dict(rows[-1]) if rows else None

    def insert_assignment(self, slug, user_id, session_id, seat, display_name=None):
        for a in self.all_active():
            if a["user_id"] == user_id or (a["lobby_slug"] == slug and (a["seat"] == seat or a["session_id"] == session_id)):
                return False
        self._assignments.append({
            "id": next(self._ids), "lobby_slug": slug, "user_id": user_id, "session_id": session_id,
            "seat": seat, "display_name": display_name, "assigned_at": now().isoformat(), "last_seen_at": now().isoformat(), "released_at": None,
        })
        return True

    def by_session(self, session_id):
        return [a for a in self.all_active() if a["session_id"] == session_id]

    def touch(self, ids):
        for a in self._assignments:
            if a["id"] in ids:
                a["last_seen_at"] = now().isoformat()

    def release(self, ids):
        for a in self._assignments:
            if a["id"] in ids:
                a["released_at"] = now().isoformat()
