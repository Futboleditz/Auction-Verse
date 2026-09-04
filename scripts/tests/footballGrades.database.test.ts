import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { before, after, beforeEach, afterEach, test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { evaluateFootballLeague, GradeInput } from '../../src/lib/footballGrades';

const db = new PGlite(); // Disposable in-memory PostgreSQL only; no production writes.
const uuid=(n:number)=>`00000000-0000-0000-0000-${String(n).padStart(12,'0')}`;
const league=uuid(1), other=uuid(2), manager=uuid(3), commissioner=uuid(4), outsider=uuid(5), competition=uuid(6), match=uuid(7), team=uuid(8);
const sql=(text:string)=>db.exec(text);
const readMigration=(file:string)=>readFile(new URL(`../../supabase/migrations/${file}`,import.meta.url),'utf8');
async function loadFunction(file:string,name:string) {
  const text=await readMigration(file); const start=text.indexOf(`create or replace function public.${name}(`);
  assert.ok(start>=0); const end=text.indexOf('$$;',text.indexOf('as $$',start));await sql(text.slice(start,end+3));
}
before(async()=>{
  await sql(await readFile(new URL('./footballH2H.schema.sql',import.meta.url),'utf8'));
  await sql(`alter table leagues add column mode text default 'AUCTION', add column total_budget_per_team numeric default 100;
    create table draft_sessions(id uuid primary key, league_id uuid,status text);
    create table draft_picks(id uuid primary key,draft_session_id uuid,team_id uuid,player_id uuid,pick_number int);
    create table football_h2h_matchups(id uuid primary key,league_id uuid,home_team_id uuid,away_team_id uuid,status text,is_finalized boolean,is_bye boolean,result text,winner_team_id uuid);
    grant select on squad_members,football_players,football_match_stats,football_matches,football_fantasy_points,draft_sessions,draft_picks,football_h2h_matchups to authenticated;
    alter table leagues enable row level security;
    alter table teams enable row level security;
    alter table squad_members enable row level security;
    alter table football_fantasy_points enable row level security;
    alter table draft_sessions enable row level security;
    alter table draft_picks enable row level security;
    alter table football_h2h_matchups enable row level security;
    -- Existing production SELECT policy predicates inspected 2026-09-04.
    create policy leagues_select_authenticated on leagues for select to authenticated using(true);
    create policy teams_select_authenticated on teams for select to authenticated using(true);
    create policy squad_read on squad_members for select to authenticated using(
      exists(select 1 from leagues l where l.id=squad_members.league_id and l.commissioner_id=auth.uid()) or
      exists(select 1 from teams t where t.league_id=squad_members.league_id and t.manager_id=auth.uid()));
    create policy points_read on football_fantasy_points for select to authenticated using(
      exists(select 1 from teams t where t.league_id=football_fantasy_points.league_id and t.manager_id=(select auth.uid())));
    create policy sessions_read on draft_sessions for select to authenticated using(
      exists(select 1 from teams t where t.league_id=draft_sessions.league_id and t.manager_id=(select auth.uid())));
    create policy picks_read on draft_picks for select to authenticated using(
      exists(select 1 from draft_sessions ds join teams t on t.league_id=ds.league_id where ds.id=draft_picks.draft_session_id and t.manager_id=(select auth.uid())));
    create policy h2h_read on football_h2h_matchups for select to authenticated using(
      exists(select 1 from leagues l where l.id=football_h2h_matchups.league_id and l.commissioner_id=(select auth.uid())) or
      exists(select 1 from teams t where t.league_id=football_h2h_matchups.league_id and t.manager_id=(select auth.uid())));`);
  await loadFunction('20260823105000_canonicalize_football_positions_and_fix_scoring.sql','canonical_football_position');
  await loadFunction('202608230630_align_classic_fpl_2026_27_core_scoring.sql','calculate_football_points');
  await loadFunction('202608230616_harden_football_matchday_integrity.sql','calculate_auctionroom_custom_points');
  // Production restricts scorer EXECUTE to server callers. Mirror that ACL.
  await sql('revoke all on function public.calculate_auctionroom_custom_points(uuid) from public, anon, authenticated');
  await sql(await readMigration('20260904052043_football_grade_inputs.sql'));
  await sql(await readMigration('20260904052708_football_grade_scorer_access.sql'));
});
after(()=>db.close());beforeEach(()=>sql('begin'));afterEach(()=>sql('rollback'));
async function seed() {
  await sql(`insert into leagues(id,commissioner_id,football_competition_id,scoring_start_at,status,max_squad_size)
    values('${league}','${commissioner}','${competition}',now()-interval '30 days','SEASON_ACTIVE',15),
    ('${other}','${outsider}','${competition}',now()-interval '30 days','SEASON_ACTIVE',15);
    insert into teams(id,league_id,manager_id,team_name) values('${team}','${league}','${manager}','Test squad');
    insert into football_matches(id,competition_id,gameweek,status,match_date) values('${match}','${competition}',1,'FINISHED',now()-interval '1 day');`);
  const pos=['GK','DEF','DEF','DEF','DEF','MID','MID','MID','MID','FWD','FWD','GK','DEF','MID','FWD'];
  for(let i=0;i<15;i++) await sql(`insert into football_players values('${uuid(100+i)}','${pos[i]}');
    insert into squad_members(league_id,team_id,player_id,acquired_price) values('${league}','${team}','${uuid(100+i)}',2);
    insert into football_match_stats(match_id,player_id,minutes_played,goals) values('${match}','${uuid(100+i)}',90,1);`);
}
async function read(id=league,user=manager):Promise<GradeInput> {
  await sql('savepoint grade_read');
  await sql(`set local role authenticated;select set_config('request.jwt.claim.sub','${user}',true);`);
  try {
    return (await db.query<{ data:GradeInput }>(`select public.get_football_grade_inputs('${id}') as data`)).rows[0].data;
  } catch(error) {
    await sql('rollback to savepoint grade_read');
    throw error;
  } finally { await sql('reset role; release savepoint grade_read'); }
}
test('member gets one scoped snapshot and real scorer output; unknown performance stays null',async()=>{
  await seed();const input=await read(); assert.equal(input.roster.length,15);assert.equal(evaluateFootballLeague(input).grades.length,1);
  const expected=(await db.query<{n:number}>(`select calculate_football_points('CLASSIC_FPL','GK',90,1,0,false,0,0,0,0,0,0,0,0,0) as n`)).rows[0].n;
  assert.equal(input.roster.find(r=>r.playerId===uuid(100))?.performance,expected);
  await sql(`delete from football_match_stats where player_id='${uuid(100)}'`);
  assert.equal((await read()).roster.find(r=>r.playerId===uuid(100))?.performance,null);
});
test('outsider cannot call RPC despite readable league/team metadata',async()=>{
  await seed();await assert.rejects(read(league,outsider),/League membership required/);
});
test('anonymous role cannot execute RPC; missing auth claim is rejected',async()=>{
  await seed();await sql('set local role anon');await assert.rejects(db.query(`select get_football_grade_inputs('${league}')`),/permission denied/);
});
test('member cannot use RPC for another league',async()=>{
  await seed();await assert.rejects(read(other,manager),/League membership required/);
});
test('commissioner respects narrower source RLS; cannot bypass points visibility',async()=>{
  await seed();await sql(`insert into football_fantasy_points(match_id,player_id,league_id,team_id,credited_points,ruleset) values('${match}','${uuid(100)}','${league}','${team}',20,'CLASSIC_FPL')`);
  assert.equal((await read()).results.length,1);assert.equal((await read(league,commissioner)).results.length,0);
});
test('live, future, other-competition, nonappearance and stale stats cannot create performance',async()=>{
  await seed();await sql(`update football_matches set status='LIVE'`);assert.ok((await read()).roster.every(r=>r.performance===null));
  await sql(`update football_matches set status='FINISHED',match_date=now()+interval '1 day'`);assert.ok((await read()).roster.every(r=>r.performance===null));
  await sql(`update football_matches set match_date=now()-interval '366 days'`);assert.ok((await read()).roster.every(r=>r.performance===null));
  await sql(`update football_matches set match_date=now()-interval '1 day',competition_id='${uuid(99)}'`);assert.ok((await read()).roster.every(r=>r.performance===null));
  await sql(`update football_matches set competition_id='${competition}';update football_match_stats set minutes_played=0`);assert.ok((await read()).roster.every(r=>r.performance===null));
});
test('draft picks scoped by session and current owner; no monetary fallback',async()=>{
  await seed();await sql(`update leagues set mode='DRAFT' where id='${league}';
    insert into draft_sessions values('${uuid(200)}','${league}','COMPLETED'),('${uuid(201)}','${other}','COMPLETED');
    insert into draft_picks values('${uuid(202)}','${uuid(200)}','${team}','${uuid(100)}',7),('${uuid(203)}','${uuid(201)}','${team}','${uuid(101)}',1);
    update squad_members set acquired_price=0;`);
  const x=await read();assert.equal(x.roster.find(r=>r.playerId===uuid(100))?.pick,7);assert.equal(x.roster.find(r=>r.playerId===uuid(101))?.pick,null);assert.equal(x.league.acquisitionComplete,true);
});
test('only genuine credited completed points after scoring start and matching ruleset are read; C/VC unmodified',async()=>{
  await seed();await sql(`insert into football_fantasy_points(match_id,player_id,league_id,team_id,base_points,credited_points,multiplier_snapshot,ruleset)
    values('${match}','${uuid(100)}','${league}','${team}',10,20,2,'CLASSIC_FPL'),('${match}','${uuid(101)}','${league}','${team}',10,15,1.5,'CLASSIC_FPL');`);
  assert.equal((await read()).results[0].points,35);
  await sql(`update football_matches set status='LIVE'`);assert.equal((await read()).results.length,0);
  await sql(`update football_matches set status='FINISHED';update leagues set scoring_start_at=now() where id='${league}'`);assert.equal((await read()).results.length,0);
});
test('H2H pending/live/finalization flags and league scope are filtered by SQL',async()=>{
  await seed();await sql(`insert into football_h2h_matchups values('${uuid(300)}','${league}','${team}','${uuid(50)}','PENDING',true,false,'HOME_WIN','${team}'),
    ('${uuid(301)}','${league}','${team}','${uuid(50)}','LIVE',true,false,'HOME_WIN','${team}'),
    ('${uuid(302)}','${league}','${team}','${uuid(50)}','COMPLETED',true,false,'HOME_WIN','${team}'),
    ('${uuid(303)}','${other}','${team}','${uuid(50)}','COMPLETED',true,false,'HOME_WIN','${team}');`);
  const x=await read();assert.equal(x.h2h.length,1);assert.equal(x.h2h[0].id,uuid(302));
});
test('repeated reads are idempotent; roster mutation affects only its league without writing grades',async()=>{
  await seed(); const a=await read();assert.deepEqual(await read(),a);
  const b=await read(other,outsider);await sql(`delete from squad_members where player_id='${uuid(100)}' and league_id='${league}'`);
  assert.equal((await read()).roster.length,14);assert.deepEqual(await read(other,outsider),b);
  assert.equal((await db.query<{n:number}>(`select count(*)::int n from football_match_stats`)).rows[0].n,15);
});
test('custom ruleset uses existing production custom scorer',async()=>{
  await seed();await sql(`update leagues set football_scoring_ruleset='AUCTIONROOM_CUSTOM' where id='${league}'`);
  const expected=(await db.query<{n:number}>(`select calculate_auctionroom_custom_points(id)::float n from football_match_stats where player_id='${uuid(100)}'`)).rows[0].n;
  assert.equal((await read()).roster.find(r=>r.playerId===uuid(100))?.performance,expected);
});
test('migration is read-only invoker and not executable by anon; no mutation authority added',async()=>{
  const p=(await db.query<{prosecdef:boolean;anon:boolean;member:boolean}>(`select prosecdef,has_function_privilege('anon',oid,'EXECUTE') anon,has_function_privilege('authenticated',oid,'EXECUTE') member from pg_proc where proname='get_football_grade_inputs'`)).rows[0];
  assert.deepEqual(p,{prosecdef:false,anon:false,member:true});
});
test('private scorer helper rejects outsiders independently and leaves scorer ACL restricted',async()=>{
  await seed();
  assert.equal((await db.query<{allowed:boolean}>("select has_function_privilege('authenticated','public.calculate_auctionroom_custom_points(uuid)','EXECUTE') allowed")).rows[0].allowed,false);
  await sql(`set local role authenticated;select set_config('request.jwt.claim.sub','${outsider}',true);`);
  await assert.rejects(db.query(`select * from auctionverse_grading_private.player_performance('${league}')`),/League membership required/);
});
