import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, CircleAlert, Users } from 'lucide-react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import { League } from '../types';
import { setFootballActiveLineupInDb } from '../lib/lineup';
import {
  DbLeague,
  DetailedSquadMember,
  fetchLeagueByIdFromDb,
  fetchSquadMembersWithDetailsFromDb,
  fetchUserTeamInLeagueFromDb,
} from '../lib/db';

interface Props {
  activeLeague: League | DbLeague;
  user: SupabaseUser | null;
}

const isFootball = (league: League | DbLeague) => {
  const sport = String((league as any).sport || '').toUpperCase();
  return sport === 'FOOTBALL' || sport === 'FOOTBALL'.replace('_', ' ');
};

export const FootballSelectionReadiness: React.FC<Props> = ({ activeLeague, user }) => {
  const [league, setLeague] = useState<DbLeague | null>(null);
  const [squad, setSquad] = useState<DetailedSquadMember[]>([]);
  const [teamId, setTeamId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user?.id || !isFootball(activeLeague)) return;
    const leagueData = await fetchLeagueByIdFromDb(activeLeague.id);
    const team = await fetchUserTeamInLeagueFromDb(activeLeague.id, user.id);
    setLeague(leagueData);
    setTeamId(team?.id || null);
    setSquad(team ? await fetchSquadMembersWithDetailsFromDb(team.id) : []);
  }, [activeLeague, user?.id]);

  useEffect(() => { load(); }, [load]);

  const activeCount = useMemo(() => squad.filter((p) => p.is_active_lineup).length, [squad]);
  const captain = squad.find((p) => p.leadership_role === 'CAPTAIN');
  const vice = squad.find((p) => p.leadership_role === 'VICE_CAPTAIN');
  const maxSquad = Number(league?.max_squad_size || (activeLeague as any).maxSquadSize || 0);
  const top11 = (league?.scoring_roster_type || (activeLeague as any).scoringRosterType) === 'TOP_11';
  const squadReady = maxSquad > 0 && squad.length === maxSquad;
  const xiReady = !top11 || activeCount === 11;
  const leadershipReady = Boolean(captain && vice);
  const ready = squadReady && xiReady && leadershipReady;

  const toggleActive = async (member: DetailedSquadMember) => {
    if (!teamId || !top11) return;
    const next = !Boolean(member.is_active_lineup);
    if (next && activeCount >= 11) {
      setError('Your active XI already has 11 players. Remove one before adding another.');
      return;
    }
    setError(null);
    setBusyId(member.id);
    const result = await setFootballActiveLineupInDb(member.id, next);
    setBusyId(null);
    if (!result.success) {
      setError(result.error || 'Could not update the active XI.');
      return;
    }
    await load();
  };

  if (!user?.id || !isFootball(activeLeague) || !teamId) return null;

  return (
    <section className={`mb-6 rounded-none border p-4 sm:p-5 ${ready ? 'border-emerald-500/25 bg-emerald-500/[0.05]' : 'border-amber-400/25 bg-amber-400/[0.05]'}`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            {ready ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : <CircleAlert className="h-4 w-4 text-amber-300" />}
            Matchday selection {ready ? 'ready' : 'incomplete'}
          </div>
          <p className="mt-1 text-[var(--text-muted)] text-[13px] leading-6">
            Football scoring only starts for your team when the squad is complete, one Captain and one Vice-Captain are selected{top11 ? ', and exactly 11 players are in the active XI' : ''}.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-[11px] font-bold normal-case tracking-normal">
          <span className={`border px-2 py-1 ${squadReady ? 'border-emerald-500/30 text-emerald-300' : 'border-amber-400/30 text-amber-200'}`}>Squad {squad.length}/{maxSquad || '—'}</span>
          {top11 && <span className={`border px-2 py-1 ${xiReady ? 'border-emerald-500/30 text-emerald-300' : 'border-amber-400/30 text-amber-200'}`}>Active XI {activeCount}/11</span>}
          <span className={`border px-2 py-1 ${leadershipReady ? 'border-emerald-500/30 text-emerald-300' : 'border-amber-400/30 text-amber-200'}`}>C/VC {captain ? 'C' : '—'} · {vice ? 'VC' : '—'}</span>
        </div>
      </div>

      {top11 && squad.length > 0 && (
        <div className="mt-4 border-t border-[#17305e] pt-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-bold text-white"><Users className="h-4 w-4 text-[var(--accent)]" />Choose Active XI</div>
            <div className="text-[11px] text-[var(--text-muted)]">Exactly 11 required</div>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {squad.map((member) => {
              const active = Boolean(member.is_active_lineup);
              return (
                <button
                  key={member.id}
                  type="button"
                  disabled={busyId === member.id}
                  onClick={() => toggleActive(member)}
                  className={`flex min-h-[44px] items-center justify-between gap-3 border px-3 py-2 text-left transition disabled:opacity-50 ${active ? 'border-[var(--accent)]/45 bg-[var(--accent)]/10' : 'border-[#17305e] bg-white/[0.02] hover:border-white/20'}`}
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-white">{member.player_name}</div>
                    <div className="mt-0.5 text-[11px] normal-case tracking-normal text-[var(--text-muted)]">{member.player_role || 'Player'}{member.leadership_role === 'CAPTAIN' ? ' · C' : member.leadership_role === 'VICE_CAPTAIN' ? ' · VC' : ''}</div>
                  </div>
                  <span className={`shrink-0 text-[11px] font-bold normal-case ${active ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'}`}>{active ? 'Active' : 'Bench'}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {!leadershipReady && squad.length > 0 && (
        <div className="mt-3 text-xs text-amber-200">Use the C and VC controls on the squad cards below to select exactly one Captain and one Vice-Captain.</div>
      )}
      {error && <div className="mt-3 text-xs font-semibold text-red-300">{error}</div>}
    </section>
  );
};
