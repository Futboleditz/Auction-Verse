/** Pure, league-local evaluation. No player names, providers, writes or clock. */
export const GRADE_VERSION = 'football_grade_v1';
export const GRADE_WEIGHTS = { strength: 30, value: 25, balance: 15, starPower: 15, depth: 15 } as const;
export type Component = keyof typeof GRADE_WEIGHTS;
export type Position = 'GK' | 'DEF' | 'MID' | 'FWD';
export interface GradeInput {
  league: { id: string; sport: string; mode: string; status: string; maxSquadSize: number; budget: number; acquisitionComplete: boolean };
  teams: { id: string; leagueId: string; name: string }[];
  roster: { teamId: string; leagueId: string; playerId: string; position: string | null; price: number | null; performance: number | null; appearances: number; pick: number | null }[];
  results: { leagueId: string; teamId: string; gameweek: number; points: number }[];
  h2h: { id: string; league_id: string; home_team_id: string; away_team_id: string | null; status: string; is_finalized: boolean; is_bye: boolean; result: string | null; winner_team_id: string | null }[];
}
export interface TeamGrade {
  teamId: string; teamName: string; overall: number; letter: string; rank: number; powerScore: number;
  components: Record<Component, number | null>; weights: Record<Component, number>;
  explanation: string; notes: string[]; coverage: number; live: boolean; mode: string;
  rankingWeights: { squad: number; fantasy: number; h2h: number }; rankedGameweeks: number;
}
export interface GradeReport { version: string; leagueId: string; grades: TeamGrade[]; unavailable: { teamId: string; teamName: string; reason: string }[] }
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const clamp = (v: number) => Math.max(0, Math.min(100, v));
const round = (v: number) => Math.round(clamp(v));
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const compareId = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
/** Midrank percentile; equal observations stay equal, including all-zero real results. */
export function percentile(value: number, sample: number[]): number {
  return sample.length ? 100 * (sample.filter(v => v < value).length + sample.filter(v => v === value).length / 2) / sample.length : 50;
}
export function letterGrade(score: number): string {
  for (const [floor, letter] of [[93,'A+'],[88,'A'],[84,'A-'],[80,'B+'],[75,'B'],[70,'B-'],[65,'C+'],[60,'C'],[55,'C-'],[45,'D']] as const) if (score >= floor) return letter;
  return 'F';
}
const positions: Position[] = ['GK', 'DEF', 'MID', 'FWD'];
// Evaluation formations only; never changes the application's lineup or scoring rules.
const formations: Record<Position, number>[] = [];
for (let def = 3; def <= 5; def++) for (let mid = 2; mid <= 5; mid++) {
  const fwd = 10 - def - mid;
  if (fwd >= 1 && fwd <= 3) formations.push({ GK: 1, DEF: def, MID: mid, FWD: fwd });
}
type Member = GradeInput['roster'][number];
function construction(members: Member[], quality: Map<string, number>, size: number) {
  const groups = Object.fromEntries(positions.map(p => [p, members.filter(m => m.position === p)
    .sort((a,b) => (quality.get(b.playerId) ?? -1) - (quality.get(a.playerId) ?? -1) || compareId(a.playerId,b.playerId))])) as Record<Position, Member[]>;
  const candidates = formations.map(f => {
    const starters = positions.flatMap(p => groups[p].slice(0, f[p]));
    return { f, starters, filled: starters.length, known: starters.flatMap(m => quality.has(m.playerId) ? [quality.get(m.playerId)!] : []) };
  }).sort((a,b) => b.filled - a.filled || b.known.reduce((s,v)=>s+v,0) - a.known.reduce((s,v)=>s+v,0));
  const best = candidates[0];
  const starterIds = new Set(best.starters.map(m => m.playerId));
  const bench = members.filter(m => !starterIds.has(m.playerId));
  const coverage = mean(positions.map(p => Math.min(1, groups[p].length / best.f[p])));
  const balance = 100 * (0.7 * best.filled / 11 + 0.3 * coverage);
  const benchSlots = size - 11;
  const knownBench = bench.flatMap(m => quality.has(m.playerId) ? [quality.get(m.playerId)!] : []);
  let depth: number | null = null;
  if (benchSlots > 0 && best.filled === 11 && bench.length === 0) depth = 0; // Real empty reserve slots.
  if (benchSlots > 0 && best.filled === 11 && knownBench.length >= Math.ceil(bench.length * 0.7) && knownBench.length) {
    const benchQuality = mean(knownBench);
    const starterQuality = best.known.length ? mean(best.known) : null;
    const dropoff = starterQuality === null ? null : starterQuality > 0 ? Math.min(100, 100 * benchQuality / starterQuality) : 100;
    if (dropoff !== null) {
      const covered = new Set(bench.filter(m => positions.includes(m.position as Position)).map(m => m.position)).size;
      depth = Math.min(1, bench.length / benchSlots) * (0.6 * benchQuality + 0.25 * dropoff + 0.15 * 100 * Math.min(1, covered / Math.min(4, benchSlots)));
    }
  }
  return { balance, depth, validXI: best.filled === 11 };
}
function explain(c: Record<Component, number | null>, mode: string): string {
  if (c.starPower! >= 80 && c.depth !== null && c.depth < 45) return 'Strong top-end performers, but limited quality beyond the strongest starting XI.';
  if (c.value !== null && c.value >= 75 && c.balance! >= 85) return mode === 'DRAFT'
    ? 'Strong returns relative to draft position, with coverage for a balanced starting XI.'
    : 'Efficient acquisition spending and coverage for a balanced starting XI.';
  if (c.strength! >= 75 && c.balance! >= 85 && c.depth !== null && c.depth >= 75) return 'A complete squad combining strong recorded performance, positional coverage and bench quality.';
  if (c.balance! < 75) return 'Positional gaps limit the starting XI options, despite the performance of the acquired players.';
  if (c.strength! >= 65) return 'Above-average recorded player performance with solid positional coverage.';
  return 'The grade reflects recorded player performance and roster construction relative to this league.';
}
export function evaluateFootballLeague(input: GradeInput): GradeReport {
  const { league } = input;
  const report: GradeReport = { version: GRADE_VERSION, leagueId: league.id, grades: [], unavailable: [] };
  if (league.sport.toUpperCase() !== 'FOOTBALL' || !['AUCTION','DRAFT'].includes(league.mode)) return report;
  const teams = input.teams.filter(t => t.leagueId === league.id);
  const ids = new Set(teams.map(t => t.id));
  const roster = input.roster.filter(m => m.leagueId === league.id && ids.has(m.teamId));
  const duplicatePlayers = new Set(roster.filter((m,i) => roster.findIndex(p => p.playerId === m.playerId) !== i).map(m => m.playerId));
  const known = roster.filter(m => !duplicatePlayers.has(m.playerId) && finite(m.performance) && m.appearances > 0);
  const sample = known.map(m => m.performance!);
  const quality = new Map(known.map(m => [m.playerId, percentile(m.performance!, sample)]));
  const priced = known.filter(m => finite(m.price) && m.price > 0);
  // Negative real performance provides no spending utility. Missing performance is never zero-filled.
  const efficiency = (m: Member) => Math.max(0, m.performance!) / m.price!;
  const valueSample = priced.map(efficiency);
  const drafted = known.filter(m => finite(m.pick) && m.pick > 0);
  const pickSample = drafted.map(m => m.pick!);
  const draftReturn = (m: Member) => quality.get(m.playerId)! - (100 - percentile(m.pick!, pickSample));
  const draftSample = drafted.map(draftReturn);
  for (const team of teams) {
    const members = roster.filter(m => m.teamId === team.id);
    const measured = members.filter(m => quality.has(m.playerId));
    let reason = '';
    if (!Number.isInteger(league.maxSquadSize) || league.maxSquadSize < 11) reason = 'A valid football squad size of at least 11 is required.';
    else if (members.some(m => duplicatePlayers.has(m.playerId)) || members.length > league.maxSquadSize) reason = 'The roster contains inconsistent player assignments.';
    else if (members.length < Math.max(11, Math.ceil(league.maxSquadSize * 0.7))) reason = `Squad incomplete: ${members.length}/${league.maxSquadSize} players. At least ${Math.max(11, Math.ceil(league.maxSquadSize * 0.7))} are needed.`;
    else if (measured.length < Math.ceil(members.length * 0.7)) reason = `Performance data unavailable for enough players (${measured.length}/${members.length} covered; 70% required).`;
    if (reason) { report.unavailable.push({ teamId: team.id, teamName: team.name, reason }); continue; }
    const ratings = measured.map(m => quality.get(m.playerId)!);
    const shape = construction(members, quality, league.maxSquadSize);
    const pricedTeam = measured.filter(m => finite(m.price) && m.price > 0);
    const draftedTeam = measured.filter(m => finite(m.pick) && m.pick > 0);
    const valueRows = league.mode === 'DRAFT' ? draftedTeam : pricedTeam;
    const value = valueRows.length >= Math.ceil(members.length * 0.7)
      ? mean(valueRows.map(m => league.mode === 'DRAFT' ? percentile(draftReturn(m), draftSample) : percentile(efficiency(m), valueSample))) : null;
    const components: Record<Component, number | null> = {
      strength: round(mean(ratings)), value: value === null ? null : round(value), balance: round(shape.balance),
      starPower: round(mean([...ratings].sort((a,b)=>b-a).slice(0,3))), depth: shape.depth === null ? null : round(shape.depth),
    };
    const keys = Object.keys(GRADE_WEIGHTS) as Component[];
    const availableWeight = keys.reduce((sum,k)=>sum + (components[k] === null ? 0 : GRADE_WEIGHTS[k]),0);
    const weights = Object.fromEntries(keys.map(k=>[k, components[k] === null ? 0 : GRADE_WEIGHTS[k] / availableWeight])) as Record<Component, number>;
    const overall = round(keys.reduce((sum,k)=>sum + (components[k] ?? 0) * weights[k],0));
    const notes = [`Recorded performance covers ${measured.length}/${members.length} acquired players.`, 'Compared only with acquired players in this league.'];
    if (value === null) notes.push(league.mode === 'DRAFT' ? 'Value unavailable: insufficient matching draft-pick history.' : 'Value unavailable: insufficient positive acquisition prices and performance.');
    if (components.depth === null) notes.push(league.maxSquadSize === 11 ? 'Depth is not applicable: this league has no reserve slots.' : 'Depth unavailable: insufficient bench performance or no complete positional XI.');
    if (!shape.validXI) notes.push('This squad cannot form a conventional 11-player football formation.');
    if (availableWeight < 100) notes.push('Unavailable components are excluded; remaining weights are proportionally rescaled.');
    report.grades.push({ teamId: team.id, teamName: team.name, overall, letter: letterGrade(overall), components, weights,
      explanation: explain(components, league.mode), notes, coverage: measured.length / members.length,
      live: !league.acquisitionComplete, mode: league.mode, rank: 0, powerScore: overall,
      rankingWeights: { squad: 1, fantasy: 0, h2h: 0 }, rankedGameweeks: 0 });
  }
  // Use only gameweeks with genuine point records for every ranked team. No missing team is assigned zero.
  const results = input.results.filter(r => r.leagueId === league.id && ids.has(r.teamId) && finite(r.points) && Number.isInteger(r.gameweek) && r.gameweek > 0);
  const weeks = [...new Set(results.map(r=>r.gameweek))].filter(w => report.grades.every(g => results.some(r=>r.teamId===g.teamId && r.gameweek===w)));
  const fantasyTotals = new Map(report.grades.map(g=>[g.teamId, results.filter(r=>r.teamId===g.teamId && weeks.includes(r.gameweek)).reduce((s,r)=>s+r.points,0)]));
  const h2h = input.h2h.filter((m,i,all)=>m.league_id===league.id && m.status==='COMPLETED' && m.is_finalized && !m.is_bye
    && ids.has(m.home_team_id) && m.away_team_id && ids.has(m.away_team_id) && m.away_team_id !== m.home_team_id
    && ((m.result==='DRAW' && m.winner_team_id===null) || (m.result==='HOME_WIN' && m.winner_team_id===m.home_team_id) || (m.result==='AWAY_WIN' && m.winner_team_id===m.away_team_id))
    && all.findIndex(other=>other.id===m.id)===i);
  const h2hRates = report.grades.map(g => {
    const played = h2h.filter(m=>m.home_team_id===g.teamId || m.away_team_id===g.teamId);
    return { teamId: g.teamId, played: played.length, rate: played.length ? mean(played.map(m=>m.result==='DRAW' ? 1/3 : m.winner_team_id===g.teamId ? 1 : 0)) * 100 : 0 };
  });
  const minPlayed = h2hRates.length ? Math.min(...h2hRates.map(r=>r.played)) : 0;
  const fantasyWeight = Math.min(0.6, weeks.length * 0.1);
  const h2hWeight = Math.min(0.1, minPlayed * 0.02);
  for (const grade of report.grades) {
    grade.rankedGameweeks = weeks.length;
    grade.rankingWeights = { squad: 1 - fantasyWeight - h2hWeight, fantasy: fantasyWeight, h2h: h2hWeight };
    grade.powerScore = Math.round(100 * clamp(grade.overall * grade.rankingWeights.squad
      + percentile(fantasyTotals.get(grade.teamId)!, [...fantasyTotals.values()]) * fantasyWeight
      + (h2hRates.find(r=>r.teamId===grade.teamId)?.rate ?? 0) * h2hWeight)) / 100;
  }
  report.grades.sort((a,b)=>b.powerScore-a.powerScore || b.overall-a.overall || compareId(a.teamId,b.teamId));
  report.grades.forEach((g,i)=>{ g.rank=i+1; });
  return report;
}
