do $$
begin
  if exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'auction_player_queue'
  ) then
    execute 'alter publication supabase_realtime drop table public.auction_player_queue';
  end if;

  if exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'auction_player_results'
  ) then
    execute 'alter publication supabase_realtime drop table public.auction_player_results';
  end if;
end $$;
