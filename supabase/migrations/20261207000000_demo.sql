-- Orbit demo: 20 test users, lobbies and which browser tab is showing which user.
-- Test money only. The private keys are for throwaway Base Sepolia wallets.

create table users (
  id bigint generated always as identity primary key,
  name text not null,
  wallet_address text not null unique,
  wallet_balance numeric not null default 0
);

create table user_keys (
  user_id bigint primary key references users (id) on delete cascade,
  private_key text not null
);

create table lobbies (
  slug text primary key,
  amount int not null check (amount between 1 and 100),
  status text not null default 'open' check (status in ('open', 'starting', 'active', 'completed', 'closed')),
  contract_address text,
  activity jsonb not null default '[]',
  busy_until timestamptz,
  created_at timestamptz not null default now()
);

create table assignments (
  id bigint generated always as identity primary key,
  lobby_slug text not null references lobbies (slug) on delete cascade,
  user_id bigint not null references users (id) on delete cascade,
  session_id text not null,
  seat int not null check (seat between 1 and 5),
  assigned_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  released_at timestamptz
);

-- The database enforces the cap of five, one user per place, and one place per tab.
create unique index one_per_seat on assignments (lobby_slug, seat) where released_at is null;
create unique index one_place_per_user on assignments (user_id) where released_at is null;
create unique index one_user_per_tab on assignments (lobby_slug, session_id) where released_at is null;

-- Anyone may read names, addresses, balances and lobbies. Keys and tab sessions are backend only:
-- they have row-level security on and no policy, so only the service key can touch them.
alter table users enable row level security;
alter table user_keys enable row level security;
alter table lobbies enable row level security;
alter table assignments enable row level security;

create policy "public read" on users for select using (true);
create policy "public read" on lobbies for select using (true);

revoke all on user_keys, assignments from anon, authenticated;
grant select on users, lobbies to anon, authenticated;
grant all on users, user_keys, lobbies, assignments to service_role;
