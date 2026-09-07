type SyncMarker = { sync_batch?: string; sync_expected_rows?: number; sync_finished?: boolean };

// A fixture's status can become FINISHED independently of player-stat ingestion.
// Only a complete batch fetched after full time proves that final stats arrived.
export function hasCompleteFinalPitchBatch(rows: { raw_pitch_data: SyncMarker | null }[]): boolean {
  const first = rows[0]?.raw_pitch_data;
  return Boolean(first?.sync_batch && first.sync_finished === true
    && first.sync_expected_rows === rows.length
    && rows.every(({ raw_pitch_data: row }) => row?.sync_batch === first.sync_batch
      && row.sync_finished === true && row.sync_expected_rows === rows.length));
}
