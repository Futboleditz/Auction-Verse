create table if not exists public.esports_import_batches (
  id uuid primary key default gen_random_uuid(),
  sport text not null check (sport in ('BGMI', 'FREE_FIRE')),
  provider text not null,
  tournament_name text not null,
  stage_name text,
  day_name text,
  scope_type text not null check (scope_type in ('MAP', 'MATCH', 'DAY', 'STAGE', 'TOURNAMENT')),
  scope_key text not null,
  source_url text,
  source_updated_at timestamptz,
  fetched_at timestamptz not null default now(),
  payload_hash text not null,
  status text not null default 'RECEIVED' check (status in ('RECEIVED', 'VALIDATED', 'APPLIED', 'REJECTED')),
  row_count integer not null default 0 check (row_count >= 0),
  error_message text,
  metadata jsonb not null default '{}'::jsonb,
  unique (provider, sport, scope_key, payload_hash)
);

create table if not exists public.esports_player_snapshots (
  id uuid primary key default gen_random_uuid(),
  import_batch_id uuid not null references public.esports_import_batches(id) on delete cascade,
  sport_player_id uuid references public.sport_players(id) on delete set null,
  source_player_key text not null,
  player_name text not null,
  team_name text,
  finishes integer check (finishes is null or finishes >= 0),
  assists integer check (assists is null or assists >= 0),
  damage numeric check (damage is null or damage >= 0),
  knocks integer check (knocks is null or knocks >= 0),
  survival_seconds integer check (survival_seconds is null or survival_seconds >= 0),
  placement integer check (placement is null or placement >= 1),
  is_mvp boolean,
  raw_stats jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (import_batch_id, source_player_key)
);

create index if not exists esports_import_batches_lookup_idx
  on public.esports_import_batches (sport, provider, scope_key, fetched_at desc);

create index if not exists esports_player_snapshots_batch_idx
  on public.esports_player_snapshots (import_batch_id);

create index if not exists esports_player_snapshots_player_idx
  on public.esports_player_snapshots (sport_player_id)
  where sport_player_id is not null;

alter table public.esports_import_batches enable row level security;
alter table public.esports_player_snapshots enable row level security;

grant select on public.esports_import_batches to authenticated;
grant select on public.esports_player_snapshots to authenticated;

create policy "Authenticated users can read esports import batches"
  on public.esports_import_batches
  for select
  to authenticated
  using (true);

create policy "Authenticated users can read esports player snapshots"
  on public.esports_player_snapshots
  for select
  to authenticated
  using (true);
