create or replace function public.merge_duplicate_auction_result()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Previous -> Skip can legitimately record the same player/session/phase again.
  -- The old trigger updated the existing row and RETURN NULL, so PostgREST
  -- INSERT ... SELECT .single() received zero rows and raised PGRST116:
  -- "Cannot coerce the result to a single JSON object".
  -- Replace the old row and allow the INSERT to proceed so the caller receives
  -- exactly one row while still preventing duplicate result records.
  delete from public.auction_player_results r
  where r.auction_session_id = new.auction_session_id
    and r.player_id = new.player_id
    and r.phase_number = new.phase_number;

  return new;
end;
$$;
