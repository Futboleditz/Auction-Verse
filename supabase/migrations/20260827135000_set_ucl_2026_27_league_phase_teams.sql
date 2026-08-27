do $$
declare
  ucl_id uuid;
begin
  select id into ucl_id
  from public.football_competitions
  where name = 'UEFA Champions League'
  limit 1;

  if ucl_id is null then
    raise exception 'UEFA Champions League competition not found';
  end if;

  insert into public.football_teams (external_api_id, competition_id, name)
  select 'ucl-2026-27:' || md5(v.name), ucl_id, v.name
  from (values
    ('AEK Athens'),('Arsenal'),('Aston Villa'),('Atlético Madrid'),('FC Barcelona'),('Bayern München'),
    ('Bodø/Glimt'),('Borussia Dortmund'),('Club Brugge'),('Como'),('Fenerbahçe'),('Feyenoord'),
    ('Galatasaray'),('Inter'),('LASK'),('RB Leipzig'),('Lens'),('Lille'),('Liverpool'),('Manchester City'),
    ('Manchester United'),('Napoli'),('Paris Saint-Germain'),('Porto'),('PSV'),('Real Betis'),('Real Madrid'),
    ('Roma'),('Sabah FK'),('Shakhtar Donetsk'),('Slavia Praha'),('ŠK Slovan Bratislava'),('Sporting CP'),
    ('VfB Stuttgart'),('Viking FK'),('Villarreal')
  ) as v(name)
  where not exists (
    select 1 from public.football_teams t
    where lower(t.name) = lower(v.name)
  );

  delete from public.football_team_competitions
  where competition_id = ucl_id
    and season = '2026/27';

  insert into public.football_team_competitions (team_id, competition_id, season)
  select t.id, ucl_id, '2026/27'
  from public.football_teams t
  where t.name in (
    'AEK Athens','Arsenal','Aston Villa','Atlético Madrid','FC Barcelona','Bayern München',
    'Bodø/Glimt','Borussia Dortmund','Club Brugge','Como','Fenerbahçe','Feyenoord',
    'Galatasaray','Inter','LASK','RB Leipzig','Lens','Lille','Liverpool','Manchester City',
    'Manchester United','Napoli','Paris Saint-Germain','Porto','PSV','Real Betis','Real Madrid',
    'Roma','Sabah FK','Shakhtar Donetsk','Slavia Praha','ŠK Slovan Bratislava','Sporting CP',
    'VfB Stuttgart','Viking FK','Villarreal'
  )
  on conflict (team_id, competition_id, season) do nothing;

  if (select count(*) from public.football_team_competitions where competition_id=ucl_id and season='2026/27') <> 36 then
    raise exception 'UCL 2026/27 league-phase membership count is not 36';
  end if;
end $$;
