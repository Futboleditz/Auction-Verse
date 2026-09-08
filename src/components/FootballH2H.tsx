import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Shield, Swords } from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { JoinedTeamWithManager } from '../lib/db';
import type { H2HMatchup } from '../lib/footballH2H';

type H2HStandingRow = {
  rank: number;
  league_id: string;
  team_id: string;
  team_name: string;
  manager_id: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  fantasy_points_for: number;
  fantasy_points_against: number;
  fantasy_points_difference: number;
  h2h_points: number;
};

const score = (value: unknown) => Math.round(Number(value || 0) * 100) / 100;

export const FootballH2H: React.FC<{ leagueId: string; teams: JoinedTeamWithManager[] }> = ({ leagueId, teams }) => {
  const [matchups, setMatchups] = useState<H2HMatchup[]>([]);
  const [standings, setStandings] = useState<H2HStandingRow[]>([]);
  const [selectedGameweek, setSelectedGameweek] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchRows = useCallback(async () => {
    const [matchupResult, standingResult] = await Promise.all([
      supabase
        .from('football_h2h_matchups')
        .select('id,league_id,round,gameweek,home_team_id,away_team_id,home_fantasy_score,away_fantasy_score,winner_team_id,result,status,is_bye,is_finalized,finalized_at')
        .eq('league_id', leagueId)
        .order('gameweek', { ascending: true }),
      supabase
        .from('football_h2h_standings')
        .select('rank,league_id,team_id,team_name,manager_id,played,won,drawn,lost,fantasy_points_for,fantasy_points_against,fantasy_points_difference,h2h_points')
        .eq('league_id', leagueId)
        .order('rank', { ascending: true }),
    ]);
    if (matchupResult.error) throw matchupResult.error;
    if (standingResult.error) throw standingResult.error;

    const matchupRows = (matchupResult.data || []) as H2HMatchup[];
    setMatchups(matchupRows);
    setStandings((standingResult.data || []) as H2HStandingRow[]);
    setSelectedGameweek((current) => {
      const weeks = Array.from(new Set(matchupRows.map((row) => row.gameweek))).sort((a, b) => a - b);
      if (current != null && weeks.includes(current)) return current;
      const active = matchupRows.find((row) => row.status === 'LIVE')
        || matchupRows.find((row) => row.status === 'PENDING');
      return active?.gameweek ?? weeks.at(-1) ?? null;
    });
  }, [leagueId]);

  const refreshRows = useCallback(async () => {
    const { error: refreshError } = await supabase.rpc('refresh_football_h2h', { p_league_id: leagueId });
    if (refreshError) throw refreshError;
    await fetchRows();
  }, [fetchRows, leagueId]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        if (!cancelled) await refreshRows();
      } catch (loadError: any) {
        if (!cancelled) setError(loadError?.message || 'Unable to load Head-to-Head data.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();

    const refreshInterval = window.setInterval(() => {
      if (!cancelled && document.visibilityState === 'visible') {
        void refreshRows().catch(() => undefined);
      }
    }, 30_000);

    const channel = supabase
      .channel(`football_h2h_${leagueId}`)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'football_h2h_matchups', filter: `league_id=eq.${leagueId}`,
      }, () => { if (!cancelled) void fetchRows(); })
      .subscribe();

    return () => {
      cancelled = true;
      window.clearInterval(refreshInterval);
      void supabase.removeChannel(channel);
    };
  }, [fetchRows, leagueId, refreshRows]);

  const teamMap = useMemo(() => new Map(teams.map((team) => [team.id, team])), [teams]);
  const gameweeks = useMemo(() => Array.from(new Set(matchups.map((row) => row.gameweek))).sort((a, b) => a - b), [matchups]);
  const selectedIndex = selectedGameweek == null ? -1 : gameweeks.indexOf(selectedGameweek);
  const currentMatchups = matchups.filter((row) => row.gameweek === selectedGameweek);
  const scheduledTeamIds = useMemo(() => new Set(matchups.flatMap((row) => [row.home_team_id, row.away_team_id].filter(Boolean))), [matchups]);
  const lateTeams = teams.filter((team) => matchups.length > 0 && !scheduledTeamIds.has(team.id));

  if (loading) return <div className="h-48 animate-pulse border border-[var(--border)] bg-[var(--secondary-surface)]" />;
  if (error) return <div className="border border-red-400/25 bg-red-500/5 p-4 text-xs text-red-200">{error}</div>;

  return <div className="space-y-5">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <div className="text-[11px] font-bold normal-case tracking-normal text-[var(--accent)]">Weekly competition</div>
        <h2 className="mt-1 text-white av-card-title">Head-to-Head</h2>
        <p className="mt-1 max-w-2xl text-[var(--text-muted)] text-[13px] leading-6">Scores come from the same locked fantasy-point records as Overall. Win 3 · Draw 1 · Loss 0.</p>
      </div>
      {gameweeks.length > 0 && <div className="flex items-center border border-[var(--border)] bg-[var(--secondary-surface)]">
        <button aria-label="Previous gameweek" disabled={selectedIndex <= 0} onClick={() => setSelectedGameweek(gameweeks[selectedIndex - 1])} className="grid h-10 w-10 place-items-center text-white disabled:opacity-30 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"><ChevronLeft className="h-4 w-4" /></button>
        <div className="min-w-[92px] border-x border-[var(--border)] px-3 text-center text-xs font-bold text-white">GW {selectedGameweek}</div>
        <button aria-label="Next gameweek" disabled={selectedIndex < 0 || selectedIndex >= gameweeks.length - 1} onClick={() => setSelectedGameweek(gameweeks[selectedIndex + 1])} className="grid h-10 w-10 place-items-center text-white disabled:opacity-30 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"><ChevronRight className="h-4 w-4" /></button>
      </div>}
    </div>

    {lateTeams.length > 0 && <div className="border border-amber-400/20 bg-amber-400/5 p-3 text-xs text-amber-100/80">{lateTeams.map((team) => team.team_name).join(', ')} joined after this H2H schedule started. Their Overall points still count, but they are not added to the current H2H schedule so existing pairings remain unchanged.</div>}

    <div className="grid gap-3 md:grid-cols-2">
      {currentMatchups.map((matchup) => {
        const home = teamMap.get(matchup.home_team_id);
        const away = matchup.away_team_id ? teamMap.get(matchup.away_team_id) : null;
        if (matchup.is_bye) return <div key={matchup.id} className="border border-[var(--border)] bg-[var(--secondary-surface)] p-4"><div className="flex items-center justify-between"><div><div className="text-sm font-bold text-white">{home?.team_name || 'Team'}</div><div className="mt-1 text-[11px] text-[var(--text-muted)]">@{home?.manager_username || 'manager'}</div></div><span className="border border-[#d9e4ff]/20 bg-[#29d39c]/10 px-2.5 py-1 text-[11px] font-bold normal-case text-[#d9e4ff]">BYE</span></div></div>;

        const statusLabel = matchup.is_finalized
          ? matchup.result === 'DRAW' ? 'Draw' : `${teamMap.get(matchup.winner_team_id || '')?.team_name || 'Winner'} won`
          : matchup.status === 'LIVE' ? 'Live' : 'Pending';
        return <div key={matchup.id} className="border border-[var(--border)] bg-[var(--secondary-surface)] p-4">
          <div className="mb-3 flex items-center justify-between"><span className="text-[11px] font-bold normal-case tracking-normal text-[var(--text-muted)]">H2H Round {matchup.round}</span><span className={`text-[11px] font-bold normal-case ${matchup.status === 'LIVE' ? 'text-red-300' : matchup.is_finalized ? 'text-emerald-300' : 'text-[var(--accent)]'}`}>{statusLabel}</span></div>
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
            <div className="min-w-0 text-right"><div className="truncate text-sm font-bold text-white">{home?.team_name || 'Home'}</div><div className="mt-1 truncate text-[11px] text-[var(--text-muted)]">@{home?.manager_username || 'manager'}</div></div>
            <div className="flex items-center gap-2 [font-family:var(--font-body)] tabular-nums text-xl font-bold text-white"><span>{score(matchup.home_fantasy_score)}</span><span className="text-[var(--text-muted)]">–</span><span>{score(matchup.away_fantasy_score)}</span></div>
            <div className="min-w-0"><div className="truncate text-sm font-bold text-white">{away?.team_name || 'Away'}</div><div className="mt-1 truncate text-[11px] text-[var(--text-muted)]">@{away?.manager_username || 'manager'}</div></div>
          </div>
        </div>;
      })}
      {!currentMatchups.length && <div className="border border-[var(--border)] bg-[var(--secondary-surface)] p-6 text-sm text-[var(--text-muted)] md:col-span-2">A Head-to-Head schedule appears when at least two manager teams have joined and the league has a Football competition.</div>}
    </div>

    <div>
      <div className="mb-3 flex items-center gap-2"><Shield className="h-4 w-4 text-[var(--accent)]" /><h3 className="text-white av-card-title">H2H Standings</h3></div>
      <div className="overflow-x-auto border border-[var(--border)]">
        <div className="min-w-[760px]">
          <div className="grid grid-cols-[46px_1fr_repeat(4,48px)_70px_70px_64px_64px] gap-2 border-b border-[var(--border)] bg-[var(--secondary-surface)] px-3 py-2 text-[11px] font-bold normal-case text-[var(--text-muted)]"><span>#</span><span>Team</span><span>P</span><span>W</span><span>D</span><span>L</span><span>PF</span><span>PA</span><span>+/-</span><span className="text-right">Pts</span></div>
          <div className="divide-y divide-[var(--border)]">{standings.map((row) => <div key={row.team_id} className="grid grid-cols-[46px_1fr_repeat(4,48px)_70px_70px_64px_64px] items-center gap-2 px-3 py-3 text-xs tabular-nums text-white"><span className="font-bold text-[var(--accent)]">#{row.rank}</span><div className="min-w-0"><div className="truncate font-bold">{row.team_name}</div><div className="truncate text-[11px] text-[var(--text-muted)]">@{teamMap.get(row.team_id)?.manager_username || 'manager'}</div></div><span>{row.played}</span><span>{row.won}</span><span>{row.drawn}</span><span>{row.lost}</span><span>{score(row.fantasy_points_for)}</span><span>{score(row.fantasy_points_against)}</span><span>{score(row.fantasy_points_difference)}</span><span className="text-right text-sm font-bold text-[var(--accent)]">{row.h2h_points}</span></div>)}</div>
          {!standings.length && <div className="p-6 text-sm text-[var(--text-muted)]">No H2H standings yet.</div>}
        </div>
      </div>
    </div>
  </div>;
};
