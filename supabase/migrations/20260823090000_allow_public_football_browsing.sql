drop policy if exists football_competitions_select_public on public.football_competitions;
create policy football_competitions_select_public
on public.football_competitions
for select
to anon
using (true);

drop policy if exists football_matches_select_public on public.football_matches;
create policy football_matches_select_public
on public.football_matches
for select
to anon
using (true);

drop policy if exists football_teams_select_public on public.football_teams;
create policy football_teams_select_public
on public.football_teams
for select
to anon
using (true);
