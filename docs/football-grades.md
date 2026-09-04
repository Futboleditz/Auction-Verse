# Auction Grades and Manager Power Rankings

Algorithm: `football_grade_v1`. This feature evaluates **current rosters**, including after trades and waivers. It does not preserve an auction-day grade or manufacture ranking movement. No LLM, paid API, rating seed, or new production dependency is used.

## Data and availability

`get_football_grade_inputs(league_id)` provides one database snapshot. The client applies the pure evaluator in `src/lib/footballGrades.ts`.

- Only Football, with mode AUCTION or DRAFT, is evaluated. Other sports return no grades.
- The configured `leagues.max_squad_size` must be an integer of at least 11.
- A team needs at least `max(11, ceil(0.70 * configured squad size))` current roster entries. Duplicate player assignments and over-capacity rosters are unavailable.
- At least `ceil(0.70 * acquired roster size)` players must have a finite recorded performance and a positive appearance count. Otherwise, the team is excluded from power rankings and receives an explanation of the missing coverage.
- A grade is “Live Grade” until the league is SEASON_ACTIVE/COMPLETED, its draft session is COMPLETED, or every team has filled the configured squad size. These are read-only interpretations; no historical league is force-completed.
- Acquisition comes from `squad_members`, including actual `acquired_price`. Draft order comes from `draft_picks` joined through a session belonging to this league and matching the current owning team. A traded-in player without a matching original pick does not receive an invented pick number.

Player performance is **mean base fantasy points per recorded appearance** (minutes > 0) over the last 365 days, only in the league's configured competition. Only FINISHED, COMPLETED, FT, AET, PEN, ENDED and MATCH FINISHED fixtures at or before the query time count. Scheduled/live matches and appearances outside this competition/window are excluded. An absent observation is NULL, not zero. Existing canonical positions and the production SQL scoring functions are reused. Classic defensive actions use the same raw-provider fallback as the existing scoring pipeline. The custom scorer's existing restricted privileges remain unchanged.

No names, auction prices, unexplained provider ratings, unplayed fixtures, or missing stats are used as substitutes for performance. Genuine negative/zero observations remain valid. The current competition's data coverage is the limiting factor; there is no cross-competition fallback.

## Exact squad algorithm

For a real observation `x` in a same-league sample `S`, define the midrank percentile:

`P(x,S) = 100 * (count(s < x) + 0.5 * count(s = x)) / count(S)`.

Equal observations are equal; an all-equal real sample is 50. Each known acquired player's quality `q` is P(player mean performance, all known acquired player means in this league). This bounds each player's influence and uses no global manager population. Known players on partially built peer teams also belong to this league sample.

| Component | Weight | Calculation before integer rounding |
|---|---:|---|
| Squad Strength | 30% | Mean q over measured squad players. |
| Value — Auction | 25% | For positive real acquisition prices: utility = max(0, actual mean performance) / price. Average each eligible player's utility percentile against this league's eligible acquisitions. At least 70% of the entire acquired roster must have both performance and positive prices; otherwise unavailable. No independent reward for unspent budget. |
| Value — Draft | 25% | Expected quality = 100 − P(actual pick number, measured acquired picks in this league). Surplus = q − expected quality. Average each eligible player's surplus percentile within that same pick sample. At least 70% of the entire acquired roster must have matching real pick history; otherwise unavailable. No price or budget is used. |
| Balance | 15% | Evaluate conventional 11-player formations: 1 GK, 3–5 DEF, 2–5 MID, 1–3 FWD, sum 11. Choose the formation filling most slots, then highest sum of known starter q, then stable formation iteration order. Balance = 100 * (0.70 * filled slots / 11 + 0.30 * mean across four positions of min(1, roster position count / required position count)). These are analytical formations, not new lineup enforcement rules. |
| Star Power | 15% | Mean of the strongest three measured player q values. |
| Depth | 15% | Reserves are players outside the chosen positional XI; reserve capacity = configured squad size − 11. With a complete XI and at least 70% measured bench coverage: fullness * (0.60 * mean bench q + 0.25 * drop-off score + 0.15 * positional cover score). Fullness = min(1, bench count / capacity). Drop-off = min(100, 100 * bench mean q / starter mean q), or 100 when starter mean is zero. Cover = 100 * min(1, number of bench positions / min(4, capacity)). A complete XI with genuinely empty reserve slots scores zero Depth. No reserve capacity, incomplete positional XI, or insufficient bench observations yields unavailable Depth. |

Round each available component to the nearest integer, bounded 0–100. Exclude unavailable components and proportionally rescale the remaining weights. Overall is the rounded weighted sum of those displayed components. The card exposes the effective weights, performance coverage and exclusion reasons. A team cannot receive an overall grade from composition alone when performance coverage fails.

Letters use the requested thresholds: A+ 93–100; A 88–92; A− 84–87; B+ 80–83; B 75–79; B− 70–74; C+ 65–69; C 60–64; C− 55–59; D 45–54; F below 45.

Explanations are fixed templates using actual available component thresholds. There are no player-name lookups or AI calls. A strong top end with weak Depth, efficient Value with Balance, a complete squad, positional gaps, or above-average recorded performance select the corresponding template; otherwise a neutral factual template is used.

## Exact power algorithm

Only gradeable teams in this league are ranked.

1. **Fantasy observations:** Sum existing `football_fantasy_points.credited_points` by team/gameweek, joining real stats and completed fixtures in this competition, after `scoring_start_at`, with the league's matching ruleset. Never recalculate C/VC credits in this feature. Missing credited points are not synthesized. Only gameweeks with at least one genuine point record for every ranked team are comparable. This may include a partially played gameweek's already completed fixtures; it is not a claim that the whole gameweek is finalized.
2. **Fantasy weight:** `wf = min(0.60, comparable gameweek count * 0.10)`. Fantasy score is the midrank percentile of each ranked team's cumulative credited points across those gameweeks.
3. **H2H:** Only status COMPLETED **and** is_finalized, non-BYE, distinct existing league opponents, and a consistent HOME_WIN/AWAY_WIN/DRAW result count. Duplicate matchup IDs are ignored. PENDING and LIVE always contribute nothing, even if their finalized flag is inconsistent. Each team's H2H score is 100 * mean(1 for win, 1/3 for draw, 0 for loss). `wh = min(0.10, minimum completed matches among ranked teams * 0.02)`. If any ranked team has no genuine result, this component has no influence.
4. **Power score:** `(1 − wf − wh) * overall + wf * fantasy score + wh * H2H score`, bounded 0–100 and rounded to two decimals. Display to one decimal.
5. Sort descending power score, then descending overall, then ascending immutable team ID using codepoint ordering. Rank is 1-based. No prior-rank history or movement is invented.

No fantasy/H2H results means exactly 100% squad evaluation. At six comparable gameweeks and at least five completed H2Hs per ranked team, the mix is 30% squad, 60% fantasy and 10% H2H. Genuine H2H can contribute independently of fantasy availability.

## Refresh, privacy and persistence

Dynamic computation was chosen to avoid stale stored grades, write triggers, queue duplication and historical migration backfills. The hook requests only the mounted league on entry, window focus, visibility return, and every 30 seconds while visible. Unmount aborts in-flight requests and removes listeners. League identity and auth revisions prevent late responses displaying another league/account's grades. Failed reads clear old results. All peer teams in the affected league are recomputed because percentiles depend on its market; no other league is recalculated.

The public RPC is SECURITY INVOKER, has an empty search path, explicitly checks membership/commissionership, and denies anonymous execution. Existing source RLS still applies to rosters, teams, draft picks, fantasy credits and H2H. In particular, a commissioner without a team continues to have the narrower existing points/draft visibility; there is no new bypass for those sources.

The production scorer functions are restricted to server callers. A separate **non-API schema** `auctionverse_grading_private` contains one SECURITY DEFINER helper with an empty search path, its own mandatory membership check, explicit current-league roster/competition restrictions, and authenticated-only execution. It returns only aggregated player performance. No access is granted to the existing `private` schema or directly to restricted scoring functions. No new table/view or change to existing RLS policies is involved. Existing indexes on roster league/player, stats player, points league/team/match, and draft session/pick support the read paths.

Share cards are local screenshot-ready dialogs. They do not publish anything, upload an image, create a public URL or add a share token. Users explicitly choose whether to distribute a screenshot.

## Migrations and verification

Both migrations have been applied to project `ikivpztvhxwrbxzjqada`; local filenames match the actual production migration history:

- `20260904052043_football_grade_inputs.sql`: initial read RPC.
- `20260904052708_football_grade_scorer_access.sql`: isolated membership-checked helper for restricted production scorer access; final RPC definition.

The second migration corrects a production ACL difference found by a member-role read after the first migration. Tests now mirror the restricted scorer ACL. No production league, team, player, trade, waiver or point records were inserted/updated/deleted by this feature's migrations or verification.

Commands:

- `npm run test:grades`: 35 engine, in-memory PostgreSQL/privacy, and React rendering assertions.
- `npm test`: existing Cricket, BGMI, Free Fire and Football H2H suites.
- `npm run test:h2h:db`: 18 existing database regressions, including both rulesets, Top 11, finalized history and 2×/1.5× leadership.
- `npm run build`: production bundle.
- Browser regression harness: start `npm run dev -- --host 127.0.0.1`, then open `http://127.0.0.1:3000/scripts/tests/footballGrades.browser.html`. It runs eight assertions automatically and reports `window.gradeBrowserTests`. It stubs the client only in that isolated localhost test page and uses explicitly synthetic test fixtures, never production mutations. It tests Overall's credited total, tab eligibility, details, missing-data refresh, league-scoped requests, auth clearing and unmount cleanup.

Production verification performed: member-role RPC reads on two real leagues; independent outsider denial for RPC/helper; anonymous EXECUTE revoked; unchanged definition hashes for existing Classic/custom scoring, leadership multiplier, match recalculation and H2H refresh. Existing wider league/team metadata policies and pre-existing security-advisor findings are not modified by this contained feature.

## Known limitations

- Data coverage is deliberately conservative. At verification time neither of the two largest football leagues had a team meeting 70% player-performance coverage. No real production positive-grade card can be claimed from those samples. Smaller/empty historical squads stay unavailable. Champions League and Sudamericana had no completed player stats; there is no fabricated preseason rating fallback.
- Positive UI behavior was verified with isolated test fixtures; member data reads were verified separately against production. A signed-in production browser flow is a separate check from those tests and from a successful deployment.
- Grades are relative evaluations, not calibrated predictions of future points. Sparse appearance samples and partial fixture schedules may change rankings as real data arrives. Missing observations are excluded with coverage shown.
- Refresh latency is up to 30 seconds while visible; no background computation when the view is closed. There is no historical rank movement or direct PNG exporter.
- The repository has 12 existing TypeScript errors in unrelated AuctionSummary/Cricket/BGMI/FreeFire files. The same errors were confirmed on untouched baseline commit `a5e68a0186232e29652ddc5146eaab06b73ecc66`. The production build passes with existing chunk-size/mixed-import warnings.
