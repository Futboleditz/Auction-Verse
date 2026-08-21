import React, { useEffect, useMemo, useState } from 'react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import { ArrowLeft, CalendarDays, Crown, Star, Trophy } from 'lucide-react';
import { League } from '../types';
import { Profile, supabase } from '../lib/supabase';
import { DbLeague, fetchLeagueByIdFromDb, fetchSquadMembersWithDetailsFromDb, fetchUserTeamInLeagueFromDb } from '../lib/db';
import { LeagueFantasyLeaderboard } from './LeagueFantasyLeaderboard';

interface FootballFantasyViewProps {
  activeLeague: League | DbLeague;
  user: SupabaseUser | null;
  profile: Profile | null;
  setCurrentTab: (tab: string) => void;
}

type PlayerPointRow = { player_id: string; base_points: number };
type Fixture = { id:string; home_team_id:string; away_team_id:string; match_date:string; status:string; gameweek:number|null; round_label:string|null };

export const FootballFantasyView: React.FC<FootballFantasyViewProps> = ({ activeLeague, user, setCurrentTab }) => {
  const leagueId = activeLeague.id;
  const [league, setLeague] = useState<DbLeague | null>(null);
  const [squad, setSquad] = useState<any[]>([]);
  const [points, setPoints] = useState<PlayerPointRow[]>([]);
  const [clubNames, setClubNames] = useState<Record<string,string>>({});
  const [fixtures, setFixtures] = useState<Fixture[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const leagueData = await fetchLeagueByIdFromDb(leagueId);
        if (!leagueData || cancelled) return;
        setLeague(leagueData);
        const myTeam = user?.id ? await fetchUserTeamInLeagueFromDb(leagueId, user.id) : null;
        const squadRows = myTeam ? await fetchSquadMembersWithDetailsFromDb(myTeam.id) : [];
        const [{ data: pointRows }, { data: fixtureRows }] = await Promise.all([
          supabase.from('football_fantasy_points').select('player_id,base_points').eq('league_id', leagueId),
          leagueData.football_competition_id
            ? supabase.from('football_matches').select('id,home_team_id,away_team_id,match_date,status,gameweek,round_label').eq('competition_id', leagueData.football_competition_id).order('match_date',{ascending:true}).limit(60)
            : Promise.resolve({ data: [] as any[] } as any),
        ]);
        if (cancelled) return;
        setSquad(squadRows);
        setPoints((pointRows || []) as PlayerPointRow[]);
        setFixtures((fixtureRows || []) as Fixture[]);
        const ids = Array.from(new Set([
          ...squadRows.map((p:any)=>p.real_team),
          ...((fixtureRows || []) as any[]).flatMap((f:any)=>[f.home_team_id,f.away_team_id]),
        ].filter((v):v is string=>Boolean(v))));
        if (ids.length) {
          const { data: teams } = await supabase.from('football_teams').select('id,name').in('id',ids);
          const map:Record<string,string> = {};
          (teams || []).forEach((t:any)=>{ map[t.id]=t.name; });
          if (!cancelled) setClubNames(map);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [leagueId, user?.id]);

  const playerTotals = useMemo(() => {
    const map = new Map<string,number>();
    points.forEach((row) => map.set(row.player_id,(map.get(row.player_id)||0)+Number(row.base_points||0)));
    return map;
  }, [points]);

  const myBreakdown = useMemo(() => squad.map((member:any) => {
    const base = playerTotals.get(member.player_id) || 0;
    const multiplier = member.leadership_role === 'CAPTAIN' ? 2 : member.leadership_role === 'VICE_CAPTAIN' ? 1.5 : 1;
    return { ...member, points: Math.round(base * multiplier * 10) / 10, multiplier };
  }).sort((a:any,b:any)=>b.points-a.points), [squad, playerTotals]);

  const counted = league?.scoring_roster_type === 'ALL_PLAYERS' ? myBreakdown : myBreakdown.slice(0,11);
  const myTotal = Math.round(counted.reduce((sum:number,row:any)=>sum+row.points,0)*10)/10;

  if (loading) return <div className="mx-auto max-w-5xl p-8 text-sm text-[var(--text-muted)]">Loading fantasy data…</div>;

  return <div className="mx-auto max-w-6xl space-y-5 pb-12">
    <button onClick={()=>setCurrentTab('auction-league')} className="inline-flex min-h-[40px] items-center gap-2 text-xs font-bold text-[var(--text-muted)] hover:text-white"><ArrowLeft className="h-4 w-4"/>Back to league</button>
    <section className="border border-[var(--border)] bg-[var(--primary-bg)] p-5 sm:p-6"><div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><div className="text-[9px] font-black uppercase tracking-[0.14em] text-[var(--accent)]">Football fantasy</div><h1 className="mt-1 text-3xl font-black text-white">{league?.name || 'League'} Points</h1><p className="mt-2 text-sm text-[var(--text-secondary)]">Synced match data only. {league?.scoring_roster_type === 'ALL_PLAYERS' ? 'The full squad counts.' : 'The best 11 scoring players count.'}</p></div><div className="border border-[var(--border)] bg-[var(--main-surface)] px-5 py-3 text-right"><div className="text-[9px] font-black uppercase text-[var(--text-muted)]">My points</div><div className="mt-1 text-2xl font-black text-[var(--accent)]">{myTotal}</div></div></div></section>

    <div className="grid gap-5 xl:grid-cols-[1fr_1fr]">
      <section className="border border-[var(--border)] bg-[var(--main-surface)] p-5"><div className="flex items-center justify-between"><div><div className="text-[9px] font-black uppercase text-[var(--accent)]">My squad</div><h2 className="mt-1 text-xl font-black text-white">Player points</h2></div><Trophy className="h-5 w-5 text-[var(--accent)]"/></div><div className="mt-4 divide-y divide-[var(--border)] border border-[var(--border)]">{myBreakdown.map((row:any,index:number)=>{const isCounted=league?.scoring_roster_type==='ALL_PLAYERS'||index<11;return <div key={row.id} className={`grid grid-cols-[1fr_auto] items-center gap-3 px-4 py-3 ${!isCounted?'opacity-45':''}`}><div><div className="flex items-center gap-2 text-sm font-extrabold text-white">{row.player_name}{row.leadership_role==='CAPTAIN'&&<Crown className="h-3.5 w-3.5 text-[var(--accent)]"/>}{row.leadership_role==='VICE_CAPTAIN'&&<Star className="h-3.5 w-3.5 text-emerald-400"/>}</div><div className="mt-1 text-[10px] text-[var(--text-muted)]">{clubNames[row.real_team]||'Unknown Club'} · {row.player_role}{!isCounted?' · not counted':''}</div></div><span className="text-sm font-black text-[var(--accent)]">{row.points} pts</span></div>})}{!myBreakdown.length&&<div className="p-6 text-sm text-[var(--text-muted)]">No squad players yet.</div>}</div></section>
      <section className="border border-[var(--border)] bg-[var(--main-surface)] p-5"><div className="flex items-center justify-between"><div><div className="text-[9px] font-black uppercase text-[var(--accent)]">Competition</div><h2 className="mt-1 text-xl font-black text-white">Fixtures</h2></div><CalendarDays className="h-5 w-5 text-[var(--accent)]"/></div><div className="mt-4 max-h-[520px] divide-y divide-[var(--border)] overflow-y-auto border border-[var(--border)]">{fixtures.map(f=><div key={f.id} className="px-4 py-3"><div className="text-sm font-black text-white">{clubNames[f.home_team_id]||'Home'} <span className="px-2 text-[var(--text-muted)]">vs</span> {clubNames[f.away_team_id]||'Away'}</div><div className="mt-1 flex items-center justify-between gap-3 text-[10px] text-[var(--text-muted)]"><span>{f.gameweek?`GW ${f.gameweek}`:f.round_label||'Fixture'} · {new Date(f.match_date).toLocaleString()}</span><span className="font-black uppercase text-[var(--accent)]">{f.status}</span></div></div>)}{!fixtures.length&&<div className="p-6 text-sm text-[var(--text-muted)]">No synced fixtures available yet.</div>}</div></section>
    </div>

    <section className="border border-[var(--border)] bg-[var(--main-surface)] p-5 sm:p-6"><LeagueFantasyLeaderboard leagueId={leagueId}/></section>
  </div>;
};
