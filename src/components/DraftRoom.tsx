import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, ChevronRight, Pause, Play, Search, Shield, SkipForward, User } from 'lucide-react';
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
    <div className={`${className} ${textClassName} flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-700 bg-slate-800 font-black uppercase text-amber-500`}>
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
    return <div className="p-8 text-center font-bold text-slate-400">No league selected.</div>;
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

  // Realtime is primary. This fallback stops the UI from getting stuck if a Realtime event is missed.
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

  if (isLoading) {
    return <div className="p-10 text-center font-bold text-slate-400">Loading Draft Room...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-xl md:flex-row md:items-center">
        <div>
          <h2 className="flex items-center gap-3 text-2xl font-black uppercase tracking-tight text-slate-100">
            <Shield className="h-6 w-6 text-amber-500" />
            {activeLeague.name} <span className="text-amber-500">Snake Draft</span>
          </h2>
          <div className="mt-2 flex gap-3 text-sm font-bold text-slate-400">
            <span>{teams.length} Teams</span><span>•</span><span>{activeLeague.max_squad_size} Rounds</span><span>•</span>
            <span>{session?.status === 'COMPLETED' ? 'COMPLETED' : session?.status === 'IN_PROGRESS' ? 'IN PROGRESS' : 'UPCOMING'}</span>
          </div>
        </div>
        {!session && isCommissioner && (
          <button onClick={startDraft} disabled={isSubmitting || teams.length < 2} className="flex items-center gap-2 rounded-xl bg-amber-500 px-6 py-3 font-black text-slate-950 disabled:opacity-50">
            <Play className="h-5 w-5" /> START DRAFT
          </button>
        )}
      </div>

      {error && <div className="flex items-center gap-3 rounded-xl border border-red-500/30 bg-red-500/10 p-4 font-bold text-red-400"><AlertCircle className="h-5 w-5" />{error}</div>}

      {!session && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center">
          <h3 className="mb-3 text-2xl font-black uppercase text-slate-100">Draft Lobby</h3>
          <p className="font-bold text-slate-400">{isCommissioner ? 'Start the draft when all managers are ready.' : 'Waiting for the commissioner to start the draft.'}</p>
        </div>
      )}

      {session?.status === 'COMPLETED' && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-8 text-center text-emerald-400">
          <h3 className="mb-2 text-3xl font-black uppercase">Draft Complete!</h3>
          <button onClick={() => setCurrentTab('roster')} className="mt-4 rounded-xl bg-emerald-500 px-8 py-3 font-black text-slate-950">VIEW ROSTERS</button>
        </div>
      )}

      {session?.status === 'IN_PROGRESS' && (
        <>
          {isCommissioner && (
            <div className="flex flex-wrap justify-end gap-3">
              <button onClick={() => controlDraft(session.is_paused ? 'resume_draft_session' : 'pause_draft_session')} disabled={isSubmitting} className="flex items-center gap-2 rounded-xl bg-slate-800 px-4 py-2 font-black text-slate-100 disabled:opacity-50">
                {session.is_paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                {session.is_paused ? 'RESUME DRAFT' : 'PAUSE DRAFT'}
              </button>
              <button onClick={() => controlDraft('skip_draft_pick')} disabled={isSubmitting || !!session.is_paused} className="flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 font-black text-slate-950 disabled:opacity-50">
                <SkipForward className="h-4 w-4" /> SKIP PICK
              </button>
            </div>
          )}

          {session.is_paused && <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-center font-bold text-amber-300">Draft paused — timer is frozen.</div>}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="space-y-6 lg:col-span-2">
              <div className={`flex flex-col items-center justify-between gap-6 rounded-2xl border p-6 shadow-2xl sm:flex-row ${isMyTurn ? 'border-amber-400 bg-amber-500 text-slate-950' : 'border-slate-700 bg-slate-900'}`}>
                <div className="flex items-center gap-4">
                  <div className={`flex h-16 w-16 items-center justify-center rounded-full text-2xl font-black ${isMyTurn ? 'bg-slate-950 text-amber-500' : 'bg-slate-800 text-slate-300'}`}>{session.current_pick_number}</div>
                  <div>
                    <div className="text-xs font-black uppercase tracking-wider opacity-80">Round {session.current_round} • Pick {session.current_pick_number}</div>
                    <h3 className={`mt-1 text-2xl font-black ${isMyTurn ? 'text-slate-950' : 'text-amber-400'}`}>{currentTeam?.team_name || 'Loading...'}</h3>
                    {isMyTurn && <div className="mt-1 text-sm font-bold uppercase">Your turn to pick!</div>}
                  </div>
                </div>
                <div className="text-center"><div className={`font-mono text-5xl font-black ${remainingSeconds <= 10 ? 'text-red-500' : ''}`}>{remainingSeconds}s</div><div className="text-xs font-bold uppercase opacity-80">Remaining</div></div>
              </div>

              <div className="flex h-[600px] flex-col rounded-2xl border border-slate-800 bg-slate-900 p-6">
                <div className="mb-6 flex items-center gap-4">
                  <h3 className="font-black text-slate-200">AVAILABLE PLAYERS</h3>
                  <div className="relative flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" /><input value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="Search player or club..." className="w-full rounded-xl border border-slate-800 bg-slate-950 py-2 pl-9 pr-4 text-sm font-bold text-slate-200 outline-none focus:border-amber-500" /></div>
                </div>
                <div className="flex-1 space-y-2 overflow-y-auto pr-2">
                  {filteredPlayers.map((player) => (
                    <div key={player.id} className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950 p-4 transition-colors hover:border-slate-600">
                      <div className="flex min-w-0 items-center gap-3">
                        <PlayerAvatar player={player} className="h-12 w-12" />
                        <div className="min-w-0">
                          <div className="truncate font-bold text-slate-200">{player.name}</div>
                          <div className="mt-1 flex flex-wrap gap-2 text-xs font-bold text-slate-500">
                            <span className="rounded-md bg-slate-900 px-2 py-0.5">{player.role}</span>
                            <span className="rounded-md bg-slate-900 px-2 py-0.5">{player.club_name || player.real_team}</span>
                          </div>
                        </div>
                      </div>
                      {isMyTurn && <button onClick={() => setSelectedPlayerId(player.id)} className="ml-3 rounded-lg bg-slate-800 px-4 py-2 text-sm font-bold text-slate-300 hover:bg-amber-500 hover:text-slate-950">SELECT</button>}
                    </div>
                  ))}
                  {!filteredPlayers.length && <div className="py-8 text-center font-bold text-slate-500">No players found.</div>}
                </div>
              </div>
            </div>

            <div className="space-y-6">
              <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
                <h3 className="mb-4 text-sm font-black uppercase tracking-widest text-slate-400">Round {session.current_round} Order</h3>
                <div className="space-y-2">
                  {session.draft_order.map((_, idx) => {
                    const reverse = session.current_round % 2 === 0;
                    const effectiveIdx = reverse ? session.draft_order.length - 1 - idx : idx;
                    const teamId = session.draft_order[effectiveIdx];
                    const team = teams.find((t) => t.id === teamId);
                    const isCurrent = teamId === session.current_team_id;
                    return <div key={teamId} className={`flex items-center gap-3 rounded-xl border p-3 ${isCurrent ? 'border-amber-500/50 bg-amber-500/10 text-amber-400' : 'border-slate-800 bg-slate-950 text-slate-400'}`}><div className="w-6 text-center text-xs font-black">{idx + 1}</div><div className="flex-1 truncate text-sm font-bold">{team?.team_name}</div>{isCurrent && <ChevronRight className="h-4 w-4" />}</div>;
                  })}
                </div>
              </div>

              <div className="flex h-[350px] flex-col rounded-2xl border border-slate-800 bg-slate-900 p-6">
                <h3 className="mb-4 text-sm font-black uppercase tracking-widest text-slate-400">Recent Picks</h3>
                <div className="flex-1 space-y-3 overflow-y-auto pr-2">
                  {[...picks].reverse().slice(0, 10).map((pick) => {
                    const player = players.find((p) => p.id === pick.player_id);
                    const team = teams.find((t) => t.id === pick.team_id);
                    return (
                      <div key={pick.id} className="flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-950 p-3">
                        <PlayerAvatar player={player} className="h-10 w-10" textClassName="text-xs" />
                        <div className="min-w-0 flex-1">
                          <div className="flex justify-between gap-2 text-[10px] font-black uppercase text-slate-500">
                            <span className="truncate">#{pick.pick_number} • {team?.team_name}</span>
                            {pick.selection_method === 'AUTO_TIMEOUT' && <span className="text-red-400">AUTO</span>}
                          </div>
                          <div className="mt-1 truncate text-sm font-bold text-slate-200">{player?.name || 'Player'}</div>
                          <div className="truncate text-xs font-bold text-slate-500">{player?.club_name || player?.real_team || ''}</div>
                        </div>
                      </div>
                    );
                  })}
                  {!picks.length && <div className="py-4 text-center text-xs font-bold text-slate-500">No picks yet.</div>}
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {selectedPlayerId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-slate-700 bg-slate-900 p-8 shadow-2xl">
            <h2 className="text-2xl font-black uppercase text-slate-100">Confirm Pick</h2>
            <p className="mt-2 text-sm font-bold text-slate-400">Are you sure you want to draft this player?</p>
            <div className="my-6 flex items-center gap-4 rounded-xl border border-slate-800 bg-slate-950 p-4">
              <PlayerAvatar player={selectedPlayer} className="h-16 w-16" textClassName="text-lg" />
              <div className="min-w-0">
                <div className="truncate text-xl font-black text-amber-400">{selectedPlayer?.name}</div>
                <div className="mt-1 text-sm font-bold text-slate-500">{selectedPlayer?.club_name || selectedPlayer?.real_team}</div>
                <div className="mt-1 text-xs font-black uppercase tracking-wider text-slate-400">{selectedPlayer?.role}</div>
              </div>
            </div>
            <div className="flex gap-4"><button onClick={() => setSelectedPlayerId(null)} disabled={isSubmitting} className="flex-1 rounded-xl bg-slate-800 px-4 py-3 font-bold text-slate-300">CANCEL</button><button onClick={confirmPick} disabled={isSubmitting} className="flex-1 rounded-xl bg-amber-500 px-4 py-3 font-black text-slate-950">{isSubmitting ? 'PICKING...' : 'CONFIRM PICK'}</button></div>
          </div>
        </div>
      )}
    </div>
  );
};
