# Football points repair — 7 September 2026

## Confirmed causes

- Pitch's basic player stats omitted `minutes_played` for 62 rows across two matches. The sync converted missing values to zero despite retaining valid minutes in `pitch_advanced.minutes_played`. This suppressed appearance and eligible clean-sheet points.
- `alreadyFinalSynced` considered any existing stat row sufficient once a fixture was marked finished. Live/partial stats could therefore prevent a subsequent final import. Completion now requires all rows from the same post-finish ingestion batch; legacy, live and incomplete batches remain retryable.
- The fantasy view and standings fetched once on mount. Both now refresh every 30 seconds while visible and on focus, without overlapping loads or clearing displayed data during refresh.
- Fantasy history selected the latest 100 fixture dates, including future fixtures. It now selects fixtures that have kicked off and paginates them. Points, statistics and player lookups are paginated; UUID filters are batched. Read errors are surfaced rather than displayed as empty scores.

## Data repair and boundaries

`scripts/sql/repair_pitch_missing_minutes.sql` repairs only zero-minute records with retained advanced minutes and no explicit basic-minutes value. It is idempotent. The existing stat trigger recalculates eligible points and queues H2H work. Production repair updated 62 records; a follow-up query found zero remaining zero-minute rows with positive retained advanced minutes. Budimir's record changed from 0 to 96 minutes, producing 10 FPL base points rather than 8.

The active league inspected still has one credited row (Fermín López, 13 points). The five other owned-player stat rows are outside their locked XI. Those exclusions are distinct from ingestion/display bugs. No historical XI, C/VC, ownership, activation time or scoring rules were rewritten. Both rulesets and Captain 2× / Vice-Captain 1.5× remain intact. Older incomplete leagues also lack leadership/readiness or a scoring start.

The deployed Pitch function was confirmed identical to the repository before modification. The parser and completion fixes are deployed; the repair script has already been applied. Frontend publication follows the repository's normal deployment flow.

## Checks

- `npm run build` passes.
- `node --import tsx --test scripts/tests/footballPoints.test.ts`: five regression tests pass (minutes fallback, complete pagination, bounded filters, SQL repair/idempotency, final-sync completion).
- `node --import tsx --test scripts/tests/footballH2H.database.test.ts scripts/tests/footballGrades.database.test.ts`: 31 database tests pass, including C/VC snapshots, both rulesets, locked XI and RLS.
- `node --import tsx src/lib/runTests.ts`: existing scoring tests pass.
- Edge entrypoint bundles successfully with remote Deno imports externalized.
- `npm run lint`: 21 existing TypeScript errors reproduced on the unmodified source using the same dependencies; no new error messages. Build success is not a clean typecheck.
- No paid external feed requests were needed for the stored-data repair. A full live-match refresh in an authenticated browser has not been observed during this change.
