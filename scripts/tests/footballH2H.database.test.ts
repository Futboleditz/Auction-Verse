import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { before, after, beforeEach, afterEach, test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite(); // Always in-memory. Never accepts a DB URL.
const migration = '20260903143738_add_football_h2h_matchdays.sql';
const readMigration = (name: string) => readFile(new URL(`../../supabase/migrations/${name}`, import.meta.url), 'utf8');
const uuid = (n: number) => `00000000-0000-0000-0000-${n.toString().padStart(12, '0')}`;
const comp = uuid(1), league = uuid(2), fixture = uuid(3), manager = uuid(4);
const team = (n: number) => uuid(10 + n);
const player = (n: number) => uuid(100 + n);
const sql = (query: string) => db.exec(query);
async function scalar<T = unknown>(query: string): Promise<T> {
  const { rows } = await db.query<Record<string, T>>(query);
  return Object.values(rows[0])[0];
}
async function loadFunction(file: string, name: string) {
  const source = await readMigration(file);
  const start = source.indexOf(`create or replace function public.${name}(`);
  assert.ok(start >= 0, `missing production function ${name}`);
  const end = source.indexOf('$$;', source.indexOf('as $$', start));
  await sql(source.slice(start, end + 3));
}
before(async () => {
  await sql(await readFile(new URL('./footballH2H.schema.sql', import.meta.url), 'utf8'));
  const positions = '20260823105000_canonicalize_football_positions_and_fix_scoring.sql';
  await loadFunction(positions, 'canonical_football_position');
  // Verified against pg_get_functiondef in production: the active calculator
  // is the 2026/27 core function, not the stale copy in the position migration.
  await loadFunction('202608230630_align_classic_fpl_2026_27_core_scoring.sql', 'calculate_football_points');
  await loadFunction('202608230616_harden_football_matchday_integrity.sql', 'calculate_auctionroom_custom_points');
  await loadFunction('202608230618_add_football_scoring_regression_checks.sql', 'football_leadership_multiplier');
  await loadFunction('202608230630_align_classic_fpl_2026_27_core_scoring.sql', 'football_scoring_regression_report');
  await loadFunction('20260823064600_enforce_football_team_selection_readiness.sql', 'football_team_selection_ready');
  const snapshots = await readMigration('20260829153500_harden_top11_scoring_snapshots.sql');
  await sql(snapshots.slice(0, snapshots.indexOf('create or replace function public.guard_football_squad_selection_after_kickoff')));
  await loadFunction('20260829153500_harden_top11_scoring_snapshots.sql', 'test_top11_scoring_integrity');
  // This is the existing trigger, verified read-only in production. The H2H
  // migration replaces only its handler, not the scoring engine or provider.
  await sql(`create function public.sync_fantasy_points_from_match_stats() returns trigger
    language plpgsql security definer set search_path='public' as $$
    begin perform recalculate_football_fantasy_points_for_match(new.match_id); return new; end; $$;
    create trigger trg_sync_fantasy_points_from_match_stats
    after insert or update on public.football_match_stats for each row
    execute function public.sync_fantasy_points_from_match_stats();`);
  await sql(await readMigration(migration));
  await sql(`create trigger trg_recalc_football_points_league
    after update of football_scoring_ruleset,scoring_roster_type,scoring_start_at,football_competition_id
    on public.leagues for each row when (new.sport='FOOTBALL')
    execute function public.trg_recalc_football_points_on_league_change();`);
});
after(() => db.close());
beforeEach(() => sql('begin'));
afterEach(() => sql('rollback'));

async function seed(roster = 'TOP_11', status = 'SEASON_ACTIVE', teams = 2, ruleset = 'CLASSIC_FPL') {
  await sql(`insert into football_matches(id,competition_id,gameweek,status,match_date)
    values ('${fixture}','${comp}',1,'FINISHED','2026-08-20');
    insert into leagues(id,commissioner_id,football_competition_id,scoring_start_at,scoring_roster_type,status,football_scoring_ruleset)
    values ('${league}','${manager}','${comp}','2026-08-01','${roster}','UPCOMING','${ruleset}');`);
  for (let i = 1; i <= teams; i++) {
    await sql(`insert into teams(id,league_id,manager_id,team_name,created_at)
      values ('${team(i)}','${league}','${uuid(20 + i)}','Team ${i}',now()-interval '${i} days');`);
  }
  await sql(`update leagues set status='${status}' where id='${league}'`);
  await sql(`insert into football_players select ('00000000-0000-0000-0000-'||lpad((100+n)::text,12,'0'))::uuid,'MID' from generate_series(1,24) n;
    insert into squad_members(league_id,team_id,player_id,is_active_lineup,leadership_role)
    select '${league}',case when n<=12 then '${team(1)}'::uuid else '${team(2)}'::uuid end,
      ('00000000-0000-0000-0000-'||lpad((100+n)::text,12,'0'))::uuid,
      n%12<>0,case when n%12=1 then 'CAPTAIN'::squad_role when n%12=2 then 'VICE_CAPTAIN'::squad_role else 'NONE'::squad_role end
    from generate_series(1,24) n;`);
}
async function score(first = 1, last = 24) {
  await sql(`insert into football_match_stats(match_id,player_id)
    select '${fixture}', ('00000000-0000-0000-0000-'||lpad((100+n)::text,12,'0'))::uuid
    from generate_series(${first},${last}) n;`);
}
async function worker() {
  // Advance only the queue's clock in the disposable DB, not production logic.
  await sql(`update private.football_h2h_work set changed_at=clock_timestamp()-interval '3 minutes';
    select private.process_football_h2h_work();`);
}
const finalized = () => scalar<boolean>(`select is_finalized from football_h2h_matchups where league_id='${league}' and gameweek=1 and not is_bye`);

test('TOP_11 requires both complete locked XIs and C/VC; 10 or 12 active rows cannot finalize', async () => {
  await seed(); await score();
  await sql(`update football_team_match_selection_snapshots set is_active_lineup=false where player_id='${player(1)}'`);
  await worker(); assert.equal(await finalized(), false);
  await sql(`update football_team_match_selection_snapshots set is_active_lineup=true where player_id in ('${player(1)}','${player(12)}');
    select private.enqueue_football_h2h('${comp}',1);`);
  await worker(); assert.equal(await finalized(), false);
  await sql(`update football_team_match_selection_snapshots set is_active_lineup=false where player_id='${player(12)}';
    update football_team_match_selection_snapshots set leadership_role='NONE' where player_id='${player(13)}';
    select private.enqueue_football_h2h('${comp}',1);`);
  await worker(); assert.equal(await finalized(), false);
  await sql(`update football_team_match_selection_snapshots set leadership_role='CAPTAIN' where player_id='${player(13)}';
    select private.enqueue_football_h2h('${comp}',1);`);
  await worker(); assert.equal(await finalized(), true);
  assert.equal(await scalar(`select home_fantasy_score::float from football_h2h_matchups where gameweek=1`), 25);
});

test('ALL_PLAYERS creates modern snapshots, scores bench players, and finalizes without historical selection snapshots', async () => {
  await seed('ALL_PLAYERS'); await score();
  assert.equal(await scalar(`select count(*)::int from football_team_match_selection_snapshots`), 24);
  assert.equal(await scalar(`select count(*)::int from football_fantasy_points`), 24);
  await sql('delete from football_team_match_selection_snapshots');
  await worker(); assert.equal(await finalized(), true);
  assert.equal(await scalar(`select home_fantasy_score::float from football_h2h_matchups where gameweek=1`), 27);
});

test('both rulesets aggregate only credited_points, preserving Captain 2x and Vice-Captain 1.5x', async () => {
  await seed('ALL_PLAYERS','SEASON_ACTIVE',2,'AUCTIONROOM_CUSTOM'); await score();
  assert.equal(await scalar(`select credited_points from football_fantasy_points where player_id='${player(1)}'`), 30);
  assert.equal(await scalar(`select credited_points from football_fantasy_points where player_id='${player(2)}'`), 22.5);
  await sql(`update football_fantasy_points set base_points=999`);
  await worker();
  assert.equal(await scalar(`select home_fantasy_score::float from football_h2h_matchups where gameweek=1`), 202.5);
});

test('finished status cannot freeze live points; post-finish scoring and quiet ingestion are required', async () => {
  await seed('ALL_PLAYERS');
  await sql(`update football_matches set status='LIVE' where id='${fixture}'`);
  await score(); await worker(); assert.equal(await finalized(), false);
  await sql(`update football_matches set status='FINISHED' where id='${fixture}'`);
  await worker(); assert.equal(await finalized(), false);
  await sql(`update football_match_stats set goals=1 where player_id='${player(1)}';
    select private.process_football_h2h_work();`);
  assert.equal(await finalized(), false, 'immediate processing must not seal partial ingestion');
  await worker(); assert.equal(await finalized(), true);
});

test('TOP_11 ignores pre-scoring-start fixtures but blocks missing eligible snapshots/credits', async () => {
  await seed(); await score();
  await sql(`insert into football_matches(competition_id,gameweek,status,match_date) values ('${comp}',1,'PENDING','2026-07-01');
    delete from football_fantasy_points where player_id='${player(1)}';`);
  await worker(); assert.equal(await finalized(), false);
  await sql(`update football_match_stats set goals=goals where player_id='${player(1)}'`);
  await worker(); assert.equal(await finalized(), true);
});

test('pending professional fixture prevents finalization and every eligible fixture needs TOP_11 snapshots', async () => {
  await seed(); await score();
  const second = uuid(5);
  await sql(`insert into football_matches(id,competition_id,gameweek,status,match_date) values ('${second}','${comp}',1,'PENDING','2026-08-21');`);
  await worker(); assert.equal(await finalized(), false);
  await sql(`update football_matches set status='FINISHED' where id='${second}';
    update private.football_h2h_fixture_settlement set scored_at=clock_timestamp() where match_id='${second}';`);
  await worker(); assert.equal(await finalized(), false, 'one complete fixture is not sufficient');
  await sql(`insert into football_match_stats(match_id,player_id) values ('${second}','${player(1)}');`);
  await worker(); assert.equal(await finalized(), true);
});

test('preseason deletion and moving a team rebuild complete rounds without duplicate BYEs', async () => {
  await seed('TOP_11','UPCOMING',3);
  await sql(`delete from teams where id='${team(3)}'`);
  assert.equal(await scalar(`select count(*)::int from football_h2h_matchups where is_bye`), 0);
  await sql(`insert into teams(id,league_id,team_name) values ('${team(4)}','${league}','Replacement');
    select private.generate_football_h2h_schedule('${league}',true);
    select private.generate_football_h2h_schedule('${league}',true);`);
  assert.equal(await scalar(`select count(*)::int from football_h2h_matchups`), 6);
  assert.equal(await scalar(`select count(distinct home_team_id)::int from football_h2h_matchups where is_bye`), 3);
  await sql(`insert into leagues(id) values ('${uuid(50)}'); update teams set league_id='${uuid(50)}' where id='${team(4)}'`);
  assert.equal(await scalar(`select count(*)::int from football_h2h_matchups where league_id='${league}' and is_bye`), 0);
});

test('activation rebases preseason rounds to scoring start; late joins remain excluded', async () => {
  await seed('ALL_PLAYERS','UPCOMING',3);
  await sql(`insert into football_matches(competition_id,gameweek,status,match_date) values ('${comp}',5,'PENDING','2026-09-01');
    update leagues set scoring_start_at='2026-09-01',status='SEASON_ACTIVE' where id='${league}';
    insert into teams(id,league_id,team_name) values ('${team(4)}','${league}','Late');`);
  assert.equal(await scalar(`select min(gameweek) from football_h2h_matchups`), 5);
  assert.equal(await scalar(`select count(*)::int from football_h2h_matchups where home_team_id='${team(4)}' or away_team_id='${team(4)}'`), 0);
});

test('extension retains seed order/origin; repeated sync is idempotent and unrelated leagues are untouched', async () => {
  await seed('TOP_11','SEASON_ACTIVE',4);
  const first = await db.query(`select home_team_id,away_team_id from football_h2h_matchups where gameweek=1 order by home_team_id`);
  await sql(`insert into leagues(id,sport,status,football_competition_id) values ('${uuid(60)}','FOOTBALL','UPCOMING','${comp}');
    insert into teams(league_id) values ('${uuid(60)}'),('${uuid(60)}');
    create temp table untouched as select * from football_h2h_matchups where league_id='${uuid(60)}';
    insert into football_matches(competition_id,gameweek,status,match_date) values ('${comp}',4,'PENDING','2026-08-25');`);
  await worker();
  const repeated = await db.query(`select away_team_id as home_team_id,home_team_id as away_team_id from football_h2h_matchups where league_id='${league}' and gameweek=4 order by 1`);
  assert.deepEqual(repeated.rows, first.rows, 'next cycle reverses the original pairs despite created_at order');
  assert.equal(await scalar(`select count(*)::int from (select * from untouched except select * from football_h2h_matchups) q`), 0);
  await sql(`update football_matches set status=status,gameweek=gameweek,competition_id=competition_id;`);
  assert.equal(await scalar(`select count(*)::int from private.football_h2h_work`), 0, 'no-op provider sync queues nothing');
  assert.equal(await scalar(`select count(*)::int from football_h2h_matchups where league_id='${league}'`), 8);
});

test('finalized scores/metadata cannot change; deleting a league still cascades', async () => {
  await seed('ALL_PLAYERS'); await score(); await worker();
  await sql(`update football_match_stats set goals=3;`);
  await worker();
  assert.equal(await scalar(`select home_fantasy_score::float from football_h2h_matchups where gameweek=1`), 27);
  for (const statement of [
    `update football_h2h_matchups set is_finalized=false,finalized_at=null`,
    `update football_h2h_matchups set round=99`,
    `delete from football_h2h_matchups`,
    `delete from teams where id='${team(1)}'`,
  ]) {
    await sql('savepoint invalid_write');
    await assert.rejects(sql(statement), /immutable|cannot be removed/);
    await sql('rollback to savepoint invalid_write');
  }
  await sql(`delete from leagues where id='${league}'`);
  assert.equal(await scalar(`select count(*)::int from football_h2h_matchups`), 0);
});

test('private league RLS, standings and refresh RPC exclude outsiders; managers keep ownership', async () => {
  await seed('ALL_PLAYERS'); await score(); await worker();
  await sql(`set local role authenticated; select set_config('request.jwt.claim.sub','${uuid(999)}',true);`);
  assert.equal(await scalar(`select count(*)::int from football_h2h_matchups`), 0);
  assert.equal(await scalar(`select count(*)::int from football_h2h_standings`), 0);
  await sql('savepoint outsider');
  await assert.rejects(sql(`select public.refresh_football_h2h('${league}')`), /Not authorized/);
  await sql('rollback to savepoint outsider');
  await sql(`select set_config('request.jwt.claim.sub','${uuid(21)}',true);`);
  assert.equal(await scalar(`select count(*)::int from football_h2h_matchups`), 1);
  assert.equal(await scalar(`select count(*)::int from football_h2h_standings`), 2);
  await sql(`select public.refresh_football_h2h('${league}')`);
  assert.equal(await scalar(`select manager_id::text from teams where id='${team(1)}'`), uuid(21));
  await sql(`select set_config('request.jwt.claim.sub','${manager}',true);`);
  assert.equal(await scalar(`select count(*)::int from football_h2h_matchups`), 1);
  await sql('reset role');
});

test('existing football regression report and locked TOP_11 recalc remain unchanged', async () => {
  await seed(); await score();
  await sql(`insert into profiles values ('${manager}')`);
  const report = await scalar<{ passed: boolean }>('select football_scoring_regression_report()');
  assert.equal(report.passed, true);
  const top11 = await scalar<{ passed: boolean }>('select test_top11_scoring_integrity()');
  assert.equal(top11.passed, true, JSON.stringify(top11));
});

test('Cron registration runs the private worker independently of browser polling', async () => {
  assert.deepEqual((await db.query(`select * from cron.job`)).rows, [{
    jobname: 'auction-verse-football-h2h', schedule: '* * * * *',
    command: 'select private.process_football_h2h_work();',
  }]);
  assert.equal(await scalar(`select has_function_privilege('authenticated','private.process_football_h2h_work()','EXECUTE')`), false);
});

test('backfill finalizes historical ALL_PLAYERS credits without snapshots; TOP_11 remains protected', async () => {
  await seed('ALL_PLAYERS'); await score();
  await sql(`delete from football_team_match_selection_snapshots;
    insert into leagues(id,commissioner_id,football_competition_id,scoring_start_at,scoring_roster_type,status)
    values ('${uuid(70)}','${manager}','${comp}','2026-08-01','TOP_11','SEASON_ACTIVE');
    insert into teams(id,league_id) values ('${uuid(71)}','${uuid(70)}'),('${uuid(72)}','${uuid(70)}');
    insert into football_fantasy_points(match_id,player_id,league_id,team_id,credited_points)
    values ('${fixture}','${player(1)}','${uuid(70)}','${uuid(71)}',10);
    -- TEST ONLY: remove H2H objects to reproduce an existing database BEFORE
    -- first application of the migration. The fantasy history stays intact.
    drop table public.football_h2h_matchups cascade;
    drop schema private cascade;`);
  await sql(await readMigration(migration));
  await worker();
  assert.equal(await finalized(), true);
  assert.equal(await scalar(`select is_finalized from football_h2h_matchups where league_id='${uuid(70)}'`), false);
  assert.equal(await scalar(`select count(*)::int from football_fantasy_points`), 25);
});

test('ALL_PLAYERS permits an authoritative zero opponent but never invents missing credits', async () => {
  await seed('ALL_PLAYERS'); await score();
  await sql(`delete from football_team_match_selection_snapshots;
    delete from football_fantasy_points where team_id='${team(2)}';
    update football_fantasy_points set credited_points=null where player_id='${player(1)}';`);
  await worker(); assert.equal(await finalized(), false);
  await sql(`update football_fantasy_points set credited_points=4 where player_id='${player(1)}';
    select private.enqueue_football_h2h('${comp}',1);`);
  await worker(); assert.equal(await finalized(), true);
  assert.equal(await scalar(`select winner_team_id::text from football_h2h_matchups`), team(1));
  assert.equal(await scalar(`select least(home_fantasy_score,away_fantasy_score)::float from football_h2h_matchups`), 0);
});

test('routine status sync and member polling never invoke schedule generation for a complete schedule', async () => {
  await seed('ALL_PLAYERS'); await score(); await worker();
  await sql(`create or replace function private.generate_football_h2h_schedule(p_league_id uuid,p_rebuild_preseason boolean default false)
    returns integer language plpgsql as $$ begin raise exception 'Unexpected schedule rebuild'; end; $$;
    update football_matches set status='FT' where id='${fixture}';
    select set_config('request.jwt.claim.sub','${manager}',true);
    select public.refresh_football_h2h('${league}');`);
  assert.equal(await scalar(`select needs_schedule from private.football_h2h_work where competition_id='${comp}'`), false);
  await worker(); assert.equal(await finalized(), true);
});

test('an existing activation gate that keeps LIVE_AUCTION does not erase the preseason schedule', async () => {
  await seed('ALL_PLAYERS','LIVE_AUCTION');
  await sql(`create temp table before_activation as select id from football_h2h_matchups;
    create function public.gate_h2h_test_activation() returns trigger language plpgsql as $$
      begin new.status:=old.status; return new; end; $$;
    create trigger trg_gate_auction_completion_until_leadership before update of status on leagues
      for each row execute function public.gate_h2h_test_activation();
    update leagues set status='SEASON_ACTIVE' where id='${league}';`);
  assert.equal(await scalar(`select status from leagues where id='${league}'`), 'LIVE_AUCTION');
  assert.equal(await scalar(`select count(*)::int from football_h2h_matchups h join before_activation b using(id)`), 1);
});

test('existing league recalculation hook automatically queues changed authoritative credits', async () => {
  await seed('ALL_PLAYERS');
  await sql(`update football_matches set status='LIVE' where id='${fixture}'`);
  await score(); await worker();
  await sql(`update leagues set football_scoring_ruleset='AUCTIONROOM_CUSTOM' where id='${league}'`);
  assert.equal(await scalar(`select count(*)::int from private.football_h2h_work`), 1);
  await worker();
  assert.equal(await scalar(`select home_fantasy_score::float from football_h2h_matchups`), 202.5);
  assert.equal(await finalized(), false);
});
