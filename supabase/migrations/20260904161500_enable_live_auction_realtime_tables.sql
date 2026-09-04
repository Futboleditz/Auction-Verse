-- Live auction clients depend on Supabase Realtime for room state synchronization.
-- Keep this migration idempotent because some tables may already be published.
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='leagues') then
    alter publication supabase_realtime add table public.leagues;
  end if;

  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='teams') then
    alter publication supabase_realtime add table public.teams;
  end if;

  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='auction_sessions') then
    alter publication supabase_realtime add table public.auction_sessions;
  end if;

  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='auction_bids') then
    alter publication supabase_realtime add table public.auction_bids;
  end if;

  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='auction_player_queue') then
    alter publication supabase_realtime add table public.auction_player_queue;
  end if;

  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='squad_members') then
    alter publication supabase_realtime add table public.squad_members;
  end if;
end $$;
