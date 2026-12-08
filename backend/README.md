# Orbit demo backend

FastAPI app for the live demo: lobbies, which tab shows which demo user, and running the circle.
Test money only.

```bash
make buildBackend     # install and test (needs uv and Foundry)
make runBackend       # http://localhost:8000
```

Secrets go in `backend/.env` (see `.env.example`). The tables are in `supabase/migrations/`;
`.venv/bin/python seed_users.py` loads `users.json` and `users.keys.json` into them.

## Deploy on Vercel
Create a second Vercel project from this repository with **Root Directory** `backend`, and add the
variables from `.env.example`. Then set `NEXT_PUBLIC_API_URL` on the web project to its address,
add the web address to `ALLOWED_ORIGINS`, and redeploy both.
