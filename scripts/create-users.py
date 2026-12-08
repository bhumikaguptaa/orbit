#!/usr/bin/env python3
"""Creates the 20 demo users: users.json (names and addresses) and users.keys.json (private keys, gitignored)."""
import json, os, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CAST = os.path.expanduser("~/.foundry/bin/cast")
NAMES = """Aisha Ben Carmen Diego Elena Farid Grace Hiro Ines Jamal
Kavya Liam Mei Nadia Omar Priya Quinn Rosa Sofia Tunde""".split()

users_path = os.path.join(ROOT, "users.json")
keys_path = os.path.join(ROOT, "users.keys.json")
if os.path.exists(users_path) or os.path.exists(keys_path):
    sys.exit("users.json or users.keys.json already exists. Not overwriting wallets.")

users, keys = [], []
for name in NAMES:
    out = json.loads(subprocess.check_output([CAST, "wallet", "new", "--json"], text=True))
    wallet = (out["data"] if isinstance(out, dict) else out)[0]
    users.append({"name": name, "walletAddress": wallet["address"], "walletBalance": 0})
    keys.append({"name": name, "walletAddress": wallet["address"], "privateKey": wallet["private_key"]})

# Keys first, readable by the owner only.
with os.fdopen(os.open(keys_path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w") as f:
    json.dump(keys, f, indent=2)
with open(users_path, "w") as f:
    json.dump(users, f, indent=2)
    f.write("\n")
print(f"Created {len(users)} users")
