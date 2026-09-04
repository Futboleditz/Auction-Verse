/** Browser-only integration test; never imported by the application. No network writes. */
import React from 'react';
import {createRoot} from 'react-dom/client';
import {FootballStandings} from '../../src/components/FootballStandings';
import {supabase} from '../../src/lib/supabase';
import {uiFixture} from './footballGrades.fixture';
import '../../src/index.css';
if (!(import.meta as any).env.DEV || location.hostname !== '127.0.0.1') throw new Error('Local Vite test harness only');

let input=uiFixture(); let denied=false; let authChange=()=>{};
let deferReply=false;
const delayedReplies:Array<()=>void>=[];
const calls:string[]=[];
// Stub only this isolated test page's client instance. Production clients are untouched.
(supabase as any).rpc=(_name:string,args:{p_league_id:string})=>({abortSignal:()=>{
  calls.push(args.p_league_id);
  const response=denied?{data:null,error:new Error('denied')}:{data:structuredClone(input),error:null};
  // Intentionally ignore abort in this test response to exercise the stale-result guard.
  return deferReply ? new Promise(resolve=>delayedReplies.push(()=>resolve(response))) : Promise.resolve(response);
}});
(supabase.auth as any).onAuthStateChange=(fn:()=>void)=>{authChange=fn;return {data:{subscription:{unsubscribe(){}}}};};
(supabase as any).from=(table:string)=>{
  let single=false;
  const result=()=>({error:null,data:table==='leagues'?{id:input.league.id,football_competition_id:'comp',scoring_roster_type:'TOP_11'}:
    table==='teams'?input.teams.map(t=>({id:t.id,league_id:t.leagueId,team_name:t.name})):
    table==='football_matches'?[{id:'match',gameweek:1,match_date:'2026-01-01',status:'FINISHED'}]:
    table==='football_fantasy_points'?[{team_id:'a',player_id:'p1',match_id:'match',credited_points:20,base_points:10,multiplier_snapshot:2},{team_id:'a',player_id:'p2',match_id:'match',credited_points:15,base_points:10,multiplier_snapshot:1.5}]:[]});
  const query:any=new Proxy({}, {get:(_,key)=>key==='then'?(resolve:any)=>Promise.resolve(result()).then(resolve):()=>{if(key==='single')single=true;return query;}});
  return query;
};
const root=createRoot(document.getElementById('test-root')!);
const render=()=>root.render(<FootballStandings key={input.league.id} leagueId={input.league.id} teams={[]} h2hSupported={false}/>);
const button=(text:string)=>[...document.querySelectorAll('button')].find(b=>b.textContent===text);
async function until(predicate:()=>boolean) {for(let i=0;i<100;i++){if(predicate())return;await new Promise(r=>setTimeout(r,30));}throw new Error('Timed out waiting for browser state');}
const passed:string[]=[];
const check=(ok:boolean,label:string)=>{if(!ok)throw new Error(label);passed.push(label);};
async function run() {
  render();await until(()=>Boolean(button('Power Rankings'))&&document.body.textContent!.includes('35'));
  check(document.body.textContent!.includes('Points Table')&&document.querySelectorAll('span').length>0,'Overall leaderboard still renders the actual 20 + 15 = 35 credited total');
  check(!button('H2H'),'H2H hidden when unsupported');
  button('Power Rankings')!.click();await until(()=>document.body.textContent!.includes('Manager Power Rankings'));
  check(Boolean([...document.querySelectorAll('button')].find(b=>b.textContent?.includes('Test Team Alpha'))),'Gradeable teams appear in rankings');
  [...document.querySelectorAll('button')].find(b=>b.textContent?.includes('Test Team Alpha'))!.click();await until(()=>Boolean(document.querySelector('dialog[open]')));
  document.querySelector<HTMLButtonElement>('[aria-label="Close grade details"]')!.click();await until(()=>!document.querySelector('dialog'));
  check(!document.querySelector('dialog'),'Grade details open and close');
  input.roster.forEach(p=>{p.performance=null;});window.dispatchEvent(new Event('focus'));
  await until(()=>!button('Power Rankings'));
  check(Boolean(button('Overall')?.getAttribute('aria-pressed')==='true'),'Roster/data refresh hides ungradeable rankings and restores Overall');
  check(document.body.textContent!.includes('Power Rankings unavailable') && document.body.textContent!.includes('Performance data unavailable'), 'Insufficient data has a visible explanation in Standings without generating a grade');
  input=uiFixture();input.league.id='second';input.teams.forEach(t=>{t.leagueId='second';t.name='Second '+t.name;});input.roster.forEach(p=>p.leagueId='second');render();
  await until(()=>Boolean(button('Power Rankings')));const start=calls.length;window.dispatchEvent(new Event('focus'));await until(()=>calls.length>start);
  check(calls.slice(start).every(id=>id==='second'),'League switch refreshes only the newly mounted league');
  deferReply=true;window.dispatchEvent(new Event('focus'));await until(()=>delayedReplies.length>0);
  input=uiFixture();input.league.id='third';input.teams.forEach(t=>{t.leagueId='third';t.name='Third '+t.name;});input.roster.forEach(p=>p.leagueId='third');deferReply=false;render();
  await until(()=>calls.includes('third') && Boolean(button('Power Rankings')) && !document.body.textContent!.includes('Second Test Team'));
  button('Power Rankings')!.click();await until(()=>Boolean([...document.querySelectorAll('button')].find(b=>b.textContent?.includes('Third Test Team Alpha'))));
  delayedReplies.splice(0).forEach(resolve=>resolve());await new Promise(r=>setTimeout(r,100));
  check(!document.body.textContent!.includes('Second Test Team') && document.body.textContent!.includes('Third Test Team Alpha'),'Late replies from the previous league cannot replace current grades');
  [...document.querySelectorAll('button')].find(b=>b.textContent?.includes('Third Test Team Alpha'))!.click();await until(()=>Boolean(document.querySelector('dialog[open]')));
  check(document.querySelector('dialog')!.scrollWidth <= document.querySelector('dialog')!.clientWidth && document.querySelector('dialog')!.getBoundingClientRect().right <= innerWidth,'Grade dialog fits the viewport without horizontal overflow');
  denied=true;authChange();await until(()=>!button('Power Rankings'));
  check(!document.querySelector('dialog')&&!document.body.textContent!.includes('Live Grade'),'Auth change clears prior grades and failed reads never reuse stale results');
  await until(()=>Boolean(document.querySelector('[aria-label="Power Rankings availability"]')));
  check(!document.querySelector('[aria-label="Power Rankings availability"]')!.textContent!.includes('Third Test Team'),'Failed authenticated reads do not retain protected per-team grade reasons');
  root.unmount();const stopped=calls.length;window.dispatchEvent(new Event('focus'));await new Promise(r=>setTimeout(r,100));
  check(calls.length===stopped,'Unmount removes refresh listeners');
  document.getElementById('results')!.textContent='PASS: '+passed.length+' browser regressions\n'+passed.join('\n');
  (window as any).gradeBrowserTests={passed:passed.length,failed:0};
}
run().catch(error=>{document.getElementById('results')!.textContent='FAIL: '+error.message;(window as any).gradeBrowserTests={passed:passed.length,failed:1,error:error.message};});
