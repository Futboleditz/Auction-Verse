import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, ChevronRight, Clock, Pause, Play, Search, Shield, SkipForward, User, Users } from 'lucide-react';
import {
  DbDraftPick,
  DbDraftSession,
  DbLeague,
  DbMasterPlayer,
  DbTeam,
  autoTimeoutDraftPickInDb,
  fetchMasterPlayersFromDb,
  fetchTeamsFromDb,
  makeDraftPickInDb,
  startDraftSessionInDb,
  subscribeToDraftRoom,
} from '../lib/db';
import { Profile, supabase } from '../lib/supabase';

type DraftSessionView = DbDraftSession & {
  is_paused?: boolean;
  paused_remaining_seconds?: number | null;
};

type DraftPlayer = DbMasterPlayer & {
  photo_url?: string | null;
  club_name?: string | null;
};

interface DraftRoomProps {
  activeLeague: DbLeague | null;
  user: any;
  profile: Profile | null;
  setCurrentTab: (tab: string) => void;
  onLeagueUpdated: () => void;
}

const PlayerAvatar: React.FC<{ player?: DraftPlayer; className: string; textClassName?: string }> = ({
  player,
  className,
  textClassName = 'text-sm',
}) => {
  const initials = player?.name
    ? player.name.split(' ').filter(Boolean).slice(0, 2).map((part) => part[0]).join('')
    : '';

  return (
    <div className={`${className} ${textClassName} flex shrink-0 items-center justify-center overflow-hidden border border-[var(--border)] bg-[var(--canvas)] font-semibold normal-case text-[var(--text-secondary)]`}>
      {player?.photo_url ? (
        <img src={player.photo_url} alt={player.name} className="h-full w-full object-cover" />
      ) : initials ? (
        initials
      ) : (
        <User className="h-1/2 w-1/2" />
      )}
    </div>
  );
};

export const DraftRoom: React.FC<DraftRoomProps> = ({ activeLeague, user, setCurrentTab, onLeagueUpdated }) => {
  if (!activeLeague) {
    return <div className="p-8 text-center text-sm text-[var(--text-muted)]">No league selected.</div>;
  }

  const [session, setSession] = useState<DraftSessionView | null>(null);
  const [picks, setPicks] = useState<DbDraftPick[]>([]);
  const [teams, setTeams] = useState<DbTeam[]>([]);
  const [players, setPlayers] = useState<DraftPlayer[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [remainingSeconds, setRemainingSeconds] = useState(30);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const timeoutGuard = useRef(false);

  const isCommissioner = activeLeague.commissioner_id === user?.id;

  const refreshDraftState = async () => {
    const { data: sessionData, error: sessionError } = await supabase
      .from('draft_sessions')
      .select('*')
      .eq('league_id', activeLeague.id)
      .maybeSingle();
    if (sessionError) throw sessionError;

    if (!sessionData) {
      setSession(null);
      setPicks([]);
      return;
    }

    setSession(sessionData as DraftSessionView);
    const { data: pickData, error: pickError } = await supabase
      .from('draft_picks')
      .select('*')
      .eq('draft_session_id', sessionData.id)
      .order('pick_number', { ascending: true });
    if (pickError) throw pickError;
    setPicks((pickData ?? []) as DbDraftPick[]);
  };

  const loadData = async () => {
    setIsLoading(true);
    setError('');
    try {
      const [teamData, basePlayerData] = await Promise.all([
        fetchTeamsFromDb(activeLeague.id),
        fetchMasterPlayersFromDb(activeLeague.sport, activeLeague.football_competition_id || undefined),
      ]);

      let playerData: DraftPlayer[] = basePlayerData as DraftPlayer[];

      if (activeLeague.sport === 'FOOTBALL' && basePlayerData.length > 0) {
        const playerIds = basePlayerData.map((player) => player.id);
        const { data: identityData, error: identityError } = await supabase
          .from('football_players')
          .select('id, photo_url, football_teams(name)')
          .in('id', playerIds);

        if (!identityError && identityData) {
          const identityMap = new Map(
            identityData.map((row: any) => [
              row.id,
              {
                photo_url: row.photo_url || null,
                club_name: row.football_teams?.name || null,
              },
            ]),
          );

          playerData = basePlayerData.map((player) => ({
            ...player,
            photo_url: identityMap.get(player.id)?.photo_url || null,
            club_name: identityMap.get(player.id)?.club_name || player.real_team || null,
          }));
        }
      }

      setTeams(teamData);
      setPlayers(playerData);
      await refreshDraftState();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load Draft Room');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [activeLeague.id]);

  useEffect(() => {
    if (!session?.id) return;
    return subscribeToDraftRoom(
      activeLeague.id,
      session.id,
      (nextSession) => {
        setSession(nextSession as DraftSessionView);
        if (nextSession.status === 'COMPLETED') onLeagueUpdated();
      },
      (newPick) => {
        setPicks((prev) => prev.some((p) => p.id === newPick.id)
          ? prev
          : [...prev, newPick].sort((a, b) => a.pick_number - b.pick_number));
      },
    );
  }, [activeLeague.id, session?.id, onLeagueUpdated]);

  useEffect(() => {
    if (!session?.id) return;
    const id = window.setInterval(() => refreshDraftState().catch(() => undefined), 3000);
    return () => window.clearInterval(id);
  }, [activeLeague.id, session?.id]);

  useEffect(() => {
    if (!session || session.status !== 'IN_PROGRESS') return;
    if (session.is_paused || !session.timer_expires_at) {
      setRemainingSeconds(session.paused_remaining_seconds ?? 0);
      return;
    }

    timeoutGuard.current = false;
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((new Date(session.timer_expires_at!).getTime() - Date.now()) / 1000));
      setRemainingSeconds(seconds);
      if (seconds > 0) {
        timeoutGuard.current = false;
        return;
      }
      if (timeoutGuard.current) return;
      timeoutGuard.current = true;

      autoTimeoutDraftPickInDb(activeLeague.id).then(async (res) => {
        await refreshDraftState().catch(() => undefined);
        if (!res.success && !/timer has not expired|draft is paused/i.test(res.error || '')) {
          setError(res.error || 'Failed to advance expired pick');
          timeoutGuard.current = false;
        }
      }).catch(async (e) => {
        await refreshDraftState().catch(() => undefined);
        setError(e instanceof Error ? e.message : 'Failed to advance expired pick');
        timeoutGuard.current = false;
      });
    };

    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [activeLeague.id, session?.timer_expires_at, session?.status, session?.is_paused, session?.paused_remaining_seconds]);

  const runControl = async (fn: 'pause_draft_session' | 'resume_draft_session' | 'skip_draft_pick') => {
    const { error: rpcError } = await supabase.rpc(fn, { p_league_id: activeLeague.id });
    if (rpcError) throw rpcError;
    await refreshDraftState();
  };

  const startDraft = async () => {
    if (!isCommissioner) return;
    setIsSubmitting(true);
    setError('');
    const res = await startDraftSessionInDb(activeLeague.id);
    if (!res.success) setError(res.error || 'Failed to start draft');
    else await loadData();
    setIsSubmitting(false);
  };

  const confirmPick = async () => {
    if (!selectedPlayerId) return;
    setIsSubmitting(true);
    setError('');
    const res = await makeDraftPickInDb(activeLeague.id, selectedPlayerId);
    if (!res.success) setError(res.error || 'Failed to make pick');
    else {
      setSelectedPlayerId(null);
      await refreshDraftState();
    }
    setIsSubmitting(false);
  };

  const controlDraft = async (fn: 'pause_draft_session' | 'resume_draft_session' | 'skip_draft_pick') => {
    if (!isCommissioner) return;
    setIsSubmitting(true);
    setError('');
    try {
      await runControl(fn);
    } catch (e: any) {
      setError(e?.message || 'Draft control failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  const currentTeam = teams.find((t) => t.id === session?.current_team_id);
  const isMyTurn = session?.status === 'IN_PROGRESS'
    && !session.is_paused
    && currentTeam?.manager_id === user?.id;

  const availablePlayers = players.filter((p) =>
    p.availability === 'ACTIVE' && !picks.some((pick) => pick.player_id === p.id));
  const filteredPlayers = availablePlayers.filter((p) =>
    p.name.toLowerCase().includes(searchTerm.toLowerCase())
    || p.role.toLowerCase().includes(searchTerm.toLowerCase())
    || (p.club_name || '').toLowerCase().includes(searchTerm.toLowerCase()));
  const selectedPlayer = players.find((p) => p.id === selectedPlayerId);
  const totalPicks = teams.length * activeLeague.max_squad_size;
  const progressPct = totalPicks > 0 ? Math.min(100, Math.round((picks.length / totalPicks) * 100)) : 0;

  if (isLoading) {
    return <div className="p-10 text-center text-sm text-[var(--text-muted)]">Loading Draft Room...</div>;
  }

  return (
    <div className="mx-auto max-w-[1512px] space-y-4 text-[var(--text-primary)]">
      <header className="border border-[var(--border)] bg-[var(--primary-bg)]">
        <div className="flex flex-col gap-4 px-4 py-4 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] font-semibold normal-case tracking-normal text-[var(--text-muted)]">
              <Shield className="h-3.5 w-3.5" />
              Snake draft
              <span>•</span>
              <span>{session?.status === 'COMPLETED' ? 'Completed' : session?.status === 'IN_PROGRESS' ? 'In progress' : 'Upcoming'}</span>
            </div>
            <h1 className="mt-1 truncate av-card-title">{activeLeague.name}</h1>
          </div>

          <div className="grid grid-cols-3 border border-[var(--border)] bg-[var(--canvas)] sm:flex sm:items-stretch">
            <div className="px-3 py-2.5 sm:min-w-[120px] sm:border-r sm:border-[var(--border)]">
              <div className="text-[11px] normal-case tracking-normal text-[var(--text-muted)]">Teams</div>
              <div className="mt-1 text-sm font-semibold tabular-nums">{teams.length}</div>
            </div>
            <div className="border-x border-[var(--border)] px-3 py-2.5 sm:min-w-[120px] sm:border-l-0">
              <div className="text-[11px] normal-case tracking-normal text-[var(--text-muted)]">Rounds</div>
              <div className="mt-1 text-sm font-semibold tabular-nums">{activeLeague.max_squad_size}</div>
            </div>
            <div className="px-3 py-2.5 sm:min-w-[120px]">
              <div className="text-[11px] normal-case tracking-normal text-[var(--text-muted)]">Progress</div>
              <div className="mt-1 text-sm font-semibold tabular-nums">{progressPct}%</div>
            </div>
          </div>
        </div>
        <div className="h-px bg-[var(--border)]"><div className="h-px bg-[var(--accent)]" style={{ width: `${progressPct}%` }} /></div>
      </header>

      {error && (
        <div className="flex items-start gap-3 border border-red-500/25 bg-red-500/[0.05] p-3 text-xs text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {!session && (
        <section className="border border-[var(--border)] bg-[var(--primary-bg)]">
          <div className="grid gap-px bg-[var(--border)] lg:grid-cols-[1fr_320px]">
            <div className="bg-[var(--primary-bg)] p-6 sm:p-8">
              <div className="text-[11px] font-semibold normal-case tracking-normal text-[var(--text-muted)]">Draft lobby</div>
              <h2 className="mt-2 av-card-title">Ready for the snake draft</h2>
              <p className="mt-2 max-w-2xl text-[var(--text-secondary)] text-[13px] leading-6">
                {isCommissioner ? 'Start when every manager is ready. The existing draft order, timer and automatic timeout logic will run as configured.' : 'Waiting for the commissioner to start the draft.'}
              </p>
            </div>
            <div className="flex items-center justify-center bg-[var(--canvas)] p-6">
              {isCommissioner ? (
                <button onClick={startDraft} disabled={isSubmitting || teams.length < 2} className="inline-flex w-full items-center justify-center gap-2 bg-[var(--accent)] px-5 py-3 text-sm transition disabled:opacity-50 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c] text-[#06253c] font-black hover:bg-[#36dcaa]">
                  <Play className="h-4 w-4" /> Start Draft
                </button>
              ) : (
                <div className="text-center text-xs text-[var(--text-muted)]">Commissioner controls the start.</div>
              )}
            </div>
          </div>
        </section>
      )}

      {session?.status === 'COMPLETED' && (
        <section className="flex flex-col gap-4 border border-emerald-500/25 bg-emerald-500/[0.05] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-sm font-semibold text-emerald-300">Draft complete</div>
            <div className="mt-1 text-xs text-[var(--text-secondary)]">All picks are finalised.</div>
          </div>
          <button onClick={() => setCurrentTab('roster')} className="border border-[var(--border-strong)] px-4 py-2 text-xs font-semibold text-white hover:bg-white/[0.03] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">View Rosters</button>
        </section>
      )}

      {session?.status === 'IN_PROGRESS' && (
        <>
          <section className="border border-[var(--border)] bg-[var(--primary-bg)]">
            <div className="grid gap-px bg-[var(--border)] lg:grid-cols-[1fr_250px]">
              <div className="bg-[var(--primary-bg)] p-5 sm:p-6">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold normal-case tracking-normal text-[var(--text-muted)]">Round {session.current_round} · Pick {session.current_pick_number}</div>
                    <div className="mt-1 truncate text-2xl font-semibold tracking-[-0.03em]">{currentTeam?.team_name || 'Loading...'}</div>
                    <div className={`mt-2 text-xs font-medium ${isMyTurn ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]'}`}>
                      {session.is_paused ? 'Draft paused' : isMyTurn ? 'Your turn to pick' : 'Waiting for this manager to pick'}
                    </div>
                  </div>
                  <div className="grid h-11 w-11 shrink-0 place-items-center border border-[var(--border)] bg-[var(--canvas)] [font-family:var(--font-body)] tabular-nums text-sm font-semibold text-[var(--text-secondary)]">#{session.current_pick_number}</div>
                </div>
              </div>
              <div className="flex items-center justify-between bg-[var(--canvas)] px-5 py-4 lg:flex-col lg:justify-center lg:text-center">
                <div className="flex items-center gap-2 text-[11px] normal-case tracking-normal text-[var(--text-muted)]"><Clock className="h-3.5 w-3.5" /> Remaining</div>
                <div className={`[font-family:var(--font-body)] tabular-nums text-4xl font-semibold tabular-nums ${remainingSeconds <= 10 ? 'text-[var(--critical)]' : 'text-white'}`}>{remainingSeconds}s</div>
              </div>
            </div>
          </section>

          {isCommissioner && (
            <section className="flex flex-col gap-3 border border-[var(--border)] bg-[var(--primary-bg)] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold"><Shield className="h-4 w-4 text-[var(--text-secondary)]" /> Host controls</div>
              <div className="grid grid-cols-2 gap-2 sm:flex">
                <button onClick={() => controlDraft(session.is_paused ? 'resume_draft_session' : 'pause_draft_session')} disabled={isSubmitting} className="inline-flex items-center justify-center gap-2 border border-[var(--border)] bg-[var(--canvas)] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">
                  {session.is_paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                  {session.is_paused ? 'Resume Draft' : 'Pause Draft'}
                </button>
                <button onClick={() => controlDraft('skip_draft_pick')} disabled={isSubmitting || !!session.is_paused} className="inline-flex items-center justify-center gap-2 border border-[var(--border)] bg-[var(--canvas)] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">
                  <SkipForward className="h-3.5 w-3.5" /> Skip Pick
                </button>
              </div>
            </section>
          )}

          <main className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_350px]">
            <section className="border border-[var(--border)] bg-[var(--primary-bg)]">
              <div className="flex flex-col gap-3 border-b border-[var(--border)] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div>
                  <div className="text-xs font-semibold">Available players</div>
                  <div className="mt-1 text-[11px] text-[var(--text-muted)]">{filteredPlayers.length} available</div>
                </div>
                <div className="relative w-full sm:w-[320px]">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="Search player, role or club" className="w-full border border-[var(--border)] bg-[var(--canvas)] py-2.5 pl-9 pr-3 text-xs text-white outline-none focus:border-[var(--border-strong)] focus:border-[#29d39c]" />
                </div>
              </div>

              <div className="max-h-[640px] overflow-y-auto">
                {filteredPlayers.map((player) => (
                  <div key={player.id} className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3 last:border-b-0 sm:px-5">
                    <div className="flex min-w-0 items-center gap-3">
                      <PlayerAvatar player={player} className="h-11 w-11" />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-white">{player.name}</div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                          <span>{player.role}</span><span>•</span><span>{player.club_name || player.real_team}</span>
                        </div>
                      </div>
                    </div>
                    {isMyTurn ? (
                      <button onClick={() => setSelectedPlayerId(player.id)} className="shrink-0 border border-[var(--border-strong)] px-3 py-2 text-[11px] font-semibold normal-case tracking-normal text-white hover:bg-white/[0.03] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">Select</button>
                    ) : (
                      <span className="shrink-0 text-[11px] text-[var(--text-muted)]">Unavailable now</span>
                    )}
                  </div>
                ))}
                {!filteredPlayers.length && <div className="px-5 py-12 text-center text-xs text-[var(--text-muted)]">No players found.</div>}
              </div>
            </section>

            <aside className="space-y-4">
              <section className="border border-[var(--border)] bg-[var(--primary-bg)]">
                <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3.5">
                  <div className="text-xs font-semibold">Round order</div>
                  <div className="text-[11px] text-[var(--text-muted)]">Round {session.current_round}</div>
                </div>
                <div>
                  {session.draft_order.map((_, idx) => {
                    const reverse = session.current_round % 2 === 0;
                    const effectiveIdx = reverse ? session.draft_order.length - 1 - idx : idx;
                    const teamId = session.draft_order[effectiveIdx];
                    const team = teams.find((t) => t.id === teamId);
                    const isCurrent = teamId === session.current_team_id;
                    return (
                      <div key={teamId} className={`flex items-center gap-3 border-b border-[var(--border)] px-4 py-3 last:border-b-0 ${isCurrent ? 'bg-white/[0.025]' : ''}`}>
                        <div className="w-5 text-right [font-family:var(--font-body)] tabular-nums text-[11px] text-[var(--text-muted)]">{idx + 1}</div>
                        <div className={`min-w-0 flex-1 truncate text-xs ${isCurrent ? 'font-semibold text-white' : 'text-[var(--text-secondary)]'}`}>{team?.team_name}</div>
                        {isCurrent && <ChevronRight className="h-4 w-4 text-[var(--accent)]" />}
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="border border-[var(--border)] bg-[var(--primary-bg)]">
                <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3.5">
                  <div className="text-xs font-semibold">Recent picks</div>
                  <div className="text-[11px] text-[var(--text-muted)]">{picks.length}</div>
                </div>
                <div className="max-h-[390px] overflow-y-auto">
                  {[...picks].reverse().slice(0, 10).map((pick) => {
                    const player = players.find((p) => p.id === pick.player_id);
                    const team = teams.find((t) => t.id === pick.team_id);
                    return (
                      <div key={pick.id} className="flex items-center gap-3 border-b border-[var(--border)] px-4 py-3 last:border-b-0">
                        <PlayerAvatar player={player} className="h-9 w-9" textClassName="text-xs" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2 text-[11px] normal-case tracking-normal text-[var(--text-muted)]">
                            <span className="truncate">#{pick.pick_number} · {team?.team_name}</span>
                            {pick.selection_method === 'AUTO_TIMEOUT' && <span className="text-[var(--critical)]">Auto</span>}
                          </div>
                          <div className="mt-1 truncate text-xs font-medium text-white">{player?.name || 'Player'}</div>
                          <div className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">{player?.club_name || player?.real_team || ''}</div>
                        </div>
                      </div>
                    );
                  })}
                  {!picks.length && <div className="px-4 py-10 text-center text-xs text-[var(--text-muted)]">No picks yet.</div>}
                </div>
              </section>
            </aside>
          </main>
        </>
      )}

      {selectedPlayerId && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md border border-[var(--border-strong)] bg-[var(--primary-bg)] p-5">
            <div className="text-[11px] font-semibold normal-case tracking-normal text-[var(--text-muted)]">Confirm pick</div>
            <h2 className="mt-1 av-card-title">Draft this player?</h2>
            <div className="my-5 flex items-center gap-4 border border-[var(--border)] bg-[var(--canvas)] p-4">
              <PlayerAvatar player={selectedPlayer} className="h-14 w-14" textClassName="text-base" />
              <div className="min-w-0">
                <div className="truncate text-base font-semibold text-white">{selectedPlayer?.name}</div>
                <div className="mt-1 text-xs text-[var(--text-secondary)]">{selectedPlayer?.club_name || selectedPlayer?.real_team}</div>
                <div className="mt-1 text-[11px] normal-case tracking-normal text-[var(--text-muted)]">{selectedPlayer?.role}</div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => setSelectedPlayerId(null)} disabled={isSubmitting} className="border border-[var(--border)] bg-[var(--canvas)] px-4 py-3 text-xs font-semibold text-white disabled:opacity-50 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">Cancel</button>
              <button onClick={confirmPick} disabled={isSubmitting} className="bg-[var(--accent)] px-4 py-3 text-xs disabled:opacity-50 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c] text-[#06253c] font-black hover:bg-[#36dcaa]">{isSubmitting ? 'Picking...' : 'Confirm Pick'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};