-- Private leagues are readable only by their commissioner/participants.
-- Exact invite-code lookup/join continues through the SECURITY DEFINER RPCs.
drop policy if exists leagues_select_authenticated on public.leagues;
drop policy if exists leagues_select_participants on public.leagues;
create policy leagues_select_participants
on public.leagues
for select
to authenticated
using (public.is_league_participant(id));

-- Team rows are private to people inside the league.
drop policy if exists teams_select_authenticated on public.teams;
drop policy if exists teams_select_league_participants on public.teams;
create policy teams_select_league_participants
on public.teams
for select
to authenticated
using (public.is_league_participant(league_id));

-- Existing member-only policies remain authoritative for auction reads.
drop policy if exists "Allow authenticated users to read bids" on public.auction_bids;
drop policy if exists "auction queue readable by authenticated users" on public.auction_player_queue;

-- Selection snapshots contain private squad decisions.
drop policy if exists "authenticated can read football selection snapshots" on public.football_team_match_selection_snapshots;
drop policy if exists football_selection_snapshots_select_members on public.football_team_match_selection_snapshots;
create policy football_selection_snapshots_select_members
on public.football_team_match_selection_snapshots
for select
to authenticated
using (public.is_league_participant(league_id));
