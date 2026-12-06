-- Kelo Social — stockage privé des tokens push Android
create table if not exists public.push_tokens (
  id uuid primary key default gen_random_uuid(),
  did text not null,
  token text not null unique,
  platform text not null check (platform = 'android'),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create index if not exists push_tokens_did_idx
  on public.push_tokens (did);

alter table public.push_tokens enable row level security;

-- Aucune policy anon/authenticated : seul le backend avec service_role accède à la table.
revoke all on table public.push_tokens from anon, authenticated;
grant all on table public.push_tokens to service_role;
