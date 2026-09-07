import { hasCompleteFinalPitchBatch } from '../../supabase/functions/sync-football-pitch/completion';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { resolvePitchMinutes } from '../../supabase/functions/sync-football-pitch/minutes';
import { allFootballRows, footballRowsByIds } from '../../src/lib/footballData';

test('Pitch minutes uses advanced data when basic stats omit minutes (Budimir regression)', () => {
  assert.equal(resolvePitchMinutes(undefined, 96), 96);
  assert.equal(resolvePitchMinutes(null, 90), 90);
  assert.equal(resolvePitchMinutes('invalid', 75), 75);
  assert.equal(resolvePitchMinutes(60, 64), 60);
  assert.equal(resolvePitchMinutes(0, 90), 0);
  assert.throws(() => resolvePitchMinutes(undefined, undefined), /unavailable/);
});

test('all point rows survive the API row limit and errors never become zero totals', async () => {
  const expected = Array.from({ length: 1250 }, (_, id) => ({ id, points: 2 }));
  const result = await allFootballRows(async (from, to) => ({ data: expected.slice(from, to + 1), error: null }));
  assert.deepEqual(result.data, expected);
  assert.equal(result.data.reduce((sum, row) => sum + row.points, 0), 2500);
  await assert.rejects(allFootballRows(async () => ({ data: null, error: { message: 'permission denied' } })), /permission denied/);
});

test('large player filters are batched without losing players', async () => {
  const ids = Array.from({ length: 137 }, (_, id) => String(id));
  const result = await footballRowsByIds(ids, async (batch, from, to) => {
    assert.ok(batch.length <= 50);
    return { data: batch.slice(from, to + 1), error: null };
  });
  assert.deepEqual(result.data, ids);
});

test('repair uses retained evidence, preserves explicit zero and is idempotent', async () => {
  const db = new PGlite();
  try {
    await db.exec(`create table football_match_stats (id int primary key, match_id int, player_id int, minutes_played int, conceded_goals int, clean_sheet boolean, raw_pitch_data jsonb);`);
    const raw = (advanced: number, explicitZero = false) => JSON.stringify({ provider: 'pitch', minutesPlayed: 0, pitch_advanced: { minutes_played: advanced }, pitch_stats: explicitZero ? [{ stats: { Minutes: { key: 'minutes_played', stat: { value: 0 } } } }] : [] });
    for (const [id, minutes, conceded, advanced, explicit] of [[1,0,0,90,false],[2,0,2,96,false],[3,0,0,90,true],[4,60,0,90,false]] as const) {
      await db.query('insert into football_match_stats values ($1,1,$1,$2,$3,false,$4)', [id,minutes,conceded,raw(advanced,explicit)]);
    }
    const repair = await readFile(new URL('../sql/repair_pitch_missing_minutes.sql', import.meta.url), 'utf8');
    const first = await db.query(repair);
    assert.equal(first.rows.length, 2);
    assert.deepEqual((await db.query('select id,minutes_played,clean_sheet from football_match_stats order by id')).rows, [
      {id:1,minutes_played:90,clean_sheet:true}, {id:2,minutes_played:96,clean_sheet:false},
      {id:3,minutes_played:0,clean_sheet:false}, {id:4,minutes_played:60,clean_sheet:false},
    ]);
    assert.equal((await db.query(repair)).rows.length, 0);
  } finally { await db.close(); }
});

test('finished fixtures retry live, legacy and partially imported batches', () => {
  const final = { sync_batch: 'new', sync_expected_rows: 2, sync_finished: true };
  const row = (marker: object) => ({ raw_pitch_data: marker });
  assert.equal(hasCompleteFinalPitchBatch([]), false);
  assert.equal(hasCompleteFinalPitchBatch([row({})]), false);
  assert.equal(hasCompleteFinalPitchBatch([row(final)]), false);
  assert.equal(hasCompleteFinalPitchBatch([row(final), row({ ...final, sync_batch: 'old' })]), false);
  assert.equal(hasCompleteFinalPitchBatch([row({ ...final, sync_finished: false }), row({ ...final, sync_finished: false })]), false);
  assert.equal(hasCompleteFinalPitchBatch([row(final), row(final)]), true);
});
