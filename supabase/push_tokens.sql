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

-- Retire toute ancienne policy éventuelle : aucun accès anon/authenticated.
do $$
declare
  policy_record record;
begin
  for policy_record in
    select policyname
    from pg_policies
    where schemaname = 'public' and tablename = 'push_tokens'
  loop
    execute format('drop policy if exists %I on public.push_tokens', policy_record.policyname);
  end loop;
end
$$;

revoke all on table public.push_tokens from anon, authenticated;
grant all on table public.push_tokens to service_role;
