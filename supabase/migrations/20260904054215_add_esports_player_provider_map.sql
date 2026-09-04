create table if not exists public.esports_player_provider_map (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  sport text not null check (sport in ('BGMI', 'FREE_FIRE')),
  source_player_key text not null,
  sport_player_id uuid not null references public.sport_players(id) on delete cascade,
  source_player_slug text,
  source_team_key text,
  source_team_name text,
  last_seen_at timestamptz not null default now(),
  raw_profile jsonb not null default '{}'::jsonb,
  unique (provider, sport, source_player_key)
);

create index if not exists esports_player_provider_map_player_idx
  on public.esports_player_provider_map (sport_player_id);

alter table public.esports_player_provider_map enable row level security;
grant select on public.esports_player_provider_map to authenticated;

create policy "Authenticated users can read esports provider player mappings"
  on public.esports_player_provider_map
  for select
  to authenticated
  using (true);
