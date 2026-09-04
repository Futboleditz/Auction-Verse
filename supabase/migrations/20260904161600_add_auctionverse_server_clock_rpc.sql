create or replace function public.auctionverse_server_now_ms()
returns bigint
language sql
stable
security definer
set search_path = public
as $$
  select floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
$$;

revoke all on function public.auctionverse_server_now_ms() from public;
grant execute on function public.auctionverse_server_now_ms() to anon, authenticated, service_role;
