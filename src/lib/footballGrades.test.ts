import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluateFootballLeague, GradeInput, letterGrade } from './footballGrades';

// Synthetic fixtures exist only in tests; production has no seed/fallback ratings.
function fixture(size=15): GradeInput {
  const positions = ['GK','DEF','DEF','DEF','DEF','MID','MID','MID','MID','FWD','FWD','GK','DEF','MID','FWD'];
  return {
    league: { id:'league-a',sport:'FOOTBALL',mode:'AUCTION',status:'SEASON_ACTIVE',maxSquadSize:size,budget:100,acquisitionComplete:true },
    teams: ['a','b'].map(id=>({id,leagueId:'league-a',name:`Test ${id}`})),
    roster: ['a','b'].flatMap((teamId,t)=>Array.from({length:size},(_,i)=>({ teamId,leagueId:'league-a',playerId:`${teamId}-${i}`,position:positions[i%15],price:2,performance:t===0?10:2,appearances:3,pick:2*i+t+1 }))),
    results: [], h2h: [],
  };
}
const grades = (input: GradeInput) => Object.fromEntries(evaluateFootballLeague(input).grades.map(g=>[g.teamId,g]));
test('materially stronger squad wins Strength and Overall; elite performers improve Star Power',()=>{
  const g=grades(fixture()); assert.ok(g.a.overall>g.b.overall); assert.ok(g.a.components.strength!>g.b.components.strength!); assert.ok(g.a.components.starPower!>g.b.components.starPower!);
});
test('high prices reduce Value; unused budget alone cannot improve it',()=>{
  const x=fixture(); const before=grades(x).a.components.value!;
  x.roster.filter(p=>p.teamId==='a').forEach(p=>{p.price=100;});
  assert.ok(grades(x).a.components.value!<before);
  const after=grades(x); x.league.budget=1000000; assert.deepEqual(grades(x),after);
});
test('balanced positions beat a concentrated roster',()=>{
  const x=fixture(); x.roster.filter(p=>p.teamId==='b').forEach(p=>{p.position='MID';});
  assert.ok(grades(x).a.components.balance!>grades(x).b.components.balance!);
  assert.equal(grades(x).b.components.depth,null);
});
test('strong XI with weak reserves loses Depth',()=>{
  const x=fixture(); const before=grades(x).a.components.depth!;
  x.roster.filter(p=>p.teamId==='a').slice(11).forEach(p=>{p.performance=-5;});
  assert.ok(grades(x).a.components.depth!<before);
});
test('missing performance never becomes a fake zero or rating; partial coverage disclosed',()=>{
  const x=fixture(); x.roster.filter(p=>p.teamId==='a').slice(0,4).forEach(p=>{p.performance=null; p.appearances=0;});
  assert.equal(grades(x).a.coverage,11/15);
  x.roster.filter(p=>p.teamId==='a')[4].performance=null;
  assert.equal(grades(x).a,undefined); assert.match(evaluateFootballLeague(x).unavailable[0].reason,/Performance data unavailable/);
  x.roster.forEach(p=>{p.performance=null;}); assert.equal(evaluateFootballLeague(x).grades.length,0);
});
test('auction Value handles null, zero, negative and nonfinite prices safely',()=>{
  for(const price of [null,0,-1,NaN,Infinity]) {
    const x=fixture(); x.roster.forEach(p=>{p.price=price;});
    const g=grades(x).a; assert.equal(g.components.value,null); assert.equal(g.weights.value,0); assert.ok(Number.isFinite(g.overall));
  }
});
test('draft Value uses actual pick order and ignores all monetary amounts',()=>{
  const x=fixture(); x.league.mode='DRAFT'; const before=grades(x);
  x.roster.forEach(p=>{p.price=null;}); assert.deepEqual(grades(x),before);
  assert.notEqual(before.a.components.value,null);
  x.roster.forEach(p=>{p.pick=null;}); assert.equal(grades(x).a.components.value,null);
});
test('later draft picks with identical output offer higher Value',()=>{
  const x=fixture(); x.league.mode='DRAFT'; x.roster.forEach(p=>{p.performance=5;p.pick=p.teamId==='a'?50:1;});
  assert.ok(grades(x).a.components.value!>grades(x).b.components.value!);
});
test('other leagues cannot influence grading or rankings',()=>{
  const x=fixture(); const before=evaluateFootballLeague(x); const other=fixture();
  x.teams.push({id:'c',leagueId:'other',name:'Other'});
  x.roster.push(...other.roster.map(p=>({...p,leagueId:'other',performance:9999})));
  x.results.push({leagueId:'other',teamId:'a',gameweek:1,points:9999});
  assert.deepEqual(evaluateFootballLeague(x),before);
});
const matchup = (status='COMPLETED'): GradeInput['h2h'][number] => ({id:'h1',league_id:'league-a',home_team_id:'a',away_team_id:'b',status,is_finalized:true,is_bye:false,result:'AWAY_WIN',winner_team_id:'b'});
test('PENDING and LIVE have exactly no influence even if incorrectly marked finalized',()=>{
  for(const status of ['PENDING','LIVE']) { const x=fixture();const before=evaluateFootballLeague(x);x.h2h=[matchup(status)];assert.deepEqual(evaluateFootballLeague(x),before); }
});
test('genuine completed H2H contributes; invalid winners, byes and unfinalized results do not',()=>{
  const x=fixture(); const before=grades(x); x.h2h=[matchup()]; const after=grades(x);
  assert.equal(after.a.rankingWeights.h2h,0.02); assert.ok(after.b.powerScore>before.b.powerScore);
  for(const bad of [{...matchup(),is_finalized:false},{...matchup(),is_bye:true},{...matchup(),winner_team_id:'unknown'}]) {x.h2h=[bad];assert.deepEqual(grades(x),before);}
});
test('completed fantasy weeks progressively affect power rank; grades remain squad evaluation',()=>{
  const x=fixture(); const before=grades(x);
  for(let gameweek=1;gameweek<=6;gameweek++) x.results.push({leagueId:'league-a',teamId:'a',gameweek,points:1},{leagueId:'league-a',teamId:'b',gameweek,points:100});
  const after=grades(x);assert.equal(after.a.overall,before.a.overall);assert.equal(after.a.rankingWeights.fantasy,0.6);assert.equal(after.b.rank,1);
});
test('missing results are not zero-filled; preseason uses 100% grade',()=>{
  const x=fixture(); const before=grades(x); assert.deepEqual(before.a.rankingWeights,{squad:1,fantasy:0,h2h:0}); assert.equal(before.a.powerScore,before.a.overall);
  x.results=[{leagueId:'league-a',teamId:'a',gameweek:1,points:99}]; assert.deepEqual(grades(x),before);
});
test('actual zero and negative fantasy scores are real observations',()=>{
  const x=fixture(); x.results=[{leagueId:'league-a',teamId:'a',gameweek:1,points:0},{leagueId:'league-a',teamId:'b',gameweek:1,points:-5}]; assert.equal(grades(x).a.rankingWeights.fantasy,0.1);
});
test('recalculation is idempotent and does not mutate input; tied teams use stable ID',()=>{
  const x=fixture(); x.roster.forEach(p=>{p.performance=3;}); const snapshot=structuredClone(x);
  const a=evaluateFootballLeague(x); assert.deepEqual(a,evaluateFootballLeague(x)); assert.deepEqual(x,snapshot);
  x.teams.reverse();x.roster.reverse();assert.deepEqual(evaluateFootballLeague(x).grades,a.grades);assert.equal(a.grades[0].teamId,'a');
});
test('configured squad sizes and live/completed acquisition are respected',()=>{
  const x=fixture(11); assert.equal(grades(x).a.components.depth,null);
  x.league.maxSquadSize=25;assert.equal(evaluateFootballLeague(x).grades.length,0);
  const y=fixture();y.league.acquisitionComplete=false;assert.equal(grades(y).a.live,true);
  y.league.acquisitionComplete=true;assert.equal(grades(y).a.live,false);
});
test('historical invalid, empty and duplicate rosters fail gracefully; unsupported sports hidden',()=>{
  const x=fixture();x.roster=[];assert.equal(evaluateFootballLeague(x).grades.length,0);
  x.league.maxSquadSize=0;assert.equal(evaluateFootballLeague(x).grades.length,0);
  const y=fixture();y.roster.push({...y.roster[0]});assert.equal(grades(y).a,undefined);
  for(const sport of ['CRICKET','BGMI','FREE_FIRE','Basketball']) {const z=fixture();z.league.sport=sport;assert.equal(evaluateFootballLeague(z).grades.length,0);}
});
test('roster changes recalculate affected league with peer normalization',()=>{
  const a=fixture(), b=fixture();b.league.id='other';b.teams.forEach(t=>t.leagueId='other');b.roster.forEach(p=>p.leagueId='other');
  const before=evaluateFootballLeague(b);const beforeA=evaluateFootballLeague(a);a.roster[0].teamId='b';
  assert.notDeepEqual(evaluateFootballLeague(a),beforeA);assert.deepEqual(evaluateFootballLeague(b),before);
});
test('letter thresholds match specification exactly',()=>{
  for(const [score,letter] of [[100,'A+'],[93,'A+'],[92,'A'],[88,'A'],[87,'A-'],[84,'A-'],[80,'B+'],[75,'B'],[70,'B-'],[65,'C+'],[60,'C'],[55,'C-'],[45,'D'],[44,'F']] as const) assert.equal(letterGrade(score),letter);
});
