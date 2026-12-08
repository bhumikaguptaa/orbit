"""Loads users.json (and the keys in users.keys.json) into Supabase. Safe to run again."""

import json
from pathlib import Path

from main import get_store

ROOT = Path(__file__).parent.parent


def main() -> None:
    store = get_store()
    users = json.loads((ROOT / "users.json").read_text())
    keys = {k["walletAddress"]: k["privateKey"] for k in json.loads((ROOT / "users.keys.json").read_text())}
    rows = [{"name": u["name"], "wallet_address": u["walletAddress"], "wallet_balance": u["walletBalance"]} for u in users]
    saved = store.db.table("users").upsert(rows, on_conflict="wallet_address").execute().data
    store.db.table("user_keys").upsert(
        [{"user_id": r["id"], "private_key": keys[r["wallet_address"]]} for r in saved], on_conflict="user_id"
    ).execute()
    print(f"Loaded {len(saved)} users and their keys")


if __name__ == "__main__":
    main()
