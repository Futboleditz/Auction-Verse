import React, { useState, useEffect, useRef } from 'react';
import { Shield, Clock, Search, ChevronRight, User, AlertCircle, Play } from 'lucide-react';
import { 
  DbLeague, DbTeam, DbMasterPlayer,
  fetchTeamsFromDb, fetchMasterPlayersFromDb, 
  subscribeToDraftRoom, startDraftSessionInDb, makeDraftPickInDb, autoTimeoutDraftPickInDb,
  DbDraftSession, DbDraftPick
} from '../lib/db';
import { supabase, Profile } from '../lib/supabase';

interface DraftRoomProps {
  activeLeague: DbLeague | null;
  user: any;
  profile: Profile | null;
  setCurrentTab: (tab: string) => void;
  onLeagueUpdated: () => void;
}

export const DraftRoom: React.FC<DraftRoomProps> = ({
  activeLeague,
  user,
  setCurrentTab,
  onLeagueUpdated
}) => {
  if (!activeLeague) {
    return <div className="text-center p-8 text-slate-400 font-bold">No league selected. Please select a league.</div>;
  }
  const [session, setSession] = useState<DbDraftSession | null>(null);
  const [picks, setPicks] = useState<DbDraftPick[]>([]);
  const [teams, setTeams] = useState<DbTeam[]>([]);
  const [players, setPlayers] = useState<DbMasterPlayer[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [remainingSeconds, setRemainingSeconds] = useState(30);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [logs, setLogs] = useState<string[]>([]);
  const addLog = (msg: string) => {
    console.log(msg);
    setLogs((prev) => [...prev.slice(-10), `${new Date().toLocaleTimeString()}: ${msg}`]);
  };
  const isCommissioner = activeLeague.commissionerId === user?.id;

  // Diagnostic state for UI
  const [diagState, setDiagState] = useState<any>({});
  useEffect(() => {
    if (session) {
      setDiagState({
        id: session.id,
        status: session.status,
        pick: session.current_pick_number,
        teamId: session.current_team_id,
        expires: session.timer_expires_at,
        leagueId: activeLeague.id,
        remainingSeconds,
        guard: hasProcessedTimeoutRef.current
      });
    }
  }, [session, remainingSeconds]);

  const loadData = async () => {
    addLog('[DraftRoom] loadData START');
    setIsLoading(true);
    setError(''); // Clear previous error
    try {
      // 3. Fetch teams
      addLog('[DraftRoom] teams FETCH START');
      const fetchedTeams = await fetchTeamsFromDb(activeLeague.id);
      setTeams(fetchedTeams);
      addLog('[DraftRoom] teams FETCH END');

      // 4. Fetch master players
      addLog('[DraftRoom] players FETCH START');
      const fetchedPlayers = await fetchMasterPlayersFromDb(activeLeague.sport, activeLeague.footballCompetitionId || undefined);
      setPlayers(fetchedPlayers);
      addLog('[DraftRoom] players FETCH END');

      // 5. Fetch draft session
      addLog('[DraftRoom] session FETCH START');
      const { data: sessionData, error: sessionError } = await supabase
        .from('draft_sessions')
        .select('*')
        .eq('league_id', activeLeague.id)
        .maybeSingle();
      
      if (sessionError) throw sessionError;
      
      addLog(`[DraftRoom] session FETCH END ${!!sessionData}`);

      // 7 & 8. Handle session
      if (!sessionData) {
        setSession(null);
        setPicks([]);
      } else {
        setSession(sessionData as DbDraftSession);
        // Fetch picks
        addLog('[DraftRoom] picks FETCH START');
        const { data: pData, error: pError } = await supabase
          .from('draft_picks')
          .select('*')
          .eq('draft_session_id', sessionData.id)
          .order('pick_number', { ascending: true });
          
        if (pError) throw pError;
        setPicks(pData ? (pData as DbDraftPick[]) : []);
        addLog('[DraftRoom] picks FETCH END');
      }
    } catch (err) {
      addLog(`[DraftRoom] LOAD ERROR ${err}`);
      setError(err instanceof Error ? err.message : 'Failed to load Draft Room');
    } finally {
      addLog('[DraftRoom] FINALLY');
      addLog('[DraftRoom] setLoading FALSE');
      addLog(`[DIAGNOSTIC] session: ${!!session}`);
      addLog(`[DIAGNOSTIC] status: ${activeLeague?.status}`);
      addLog(`[DIAGNOSTIC] mode: ${activeLeague.mode}`);
      addLog(`[DIAGNOSTIC] commID: ${activeLeague.commissioner_id}`);
      addLog(`[DIAGNOSTIC] userID: ${user?.id}`);
      addLog(`[DIAGNOSTIC] teams.len: ${teams.length}`);
      addLog(`[DIAGNOSTIC] isComm: ${isCommissioner}`);
      setIsLoading(false);
    }
  };

  useEffect(() => {
    addLog(`[DraftRoom] INITIAL LOAD EFFECT ${activeLeague.id}`);
    loadData();
  }, [activeLeague.id]);

  useEffect(() => {
    addLog('[DraftRoom] MOUNT');
    return () => addLog('[DraftRoom] UNMOUNT');
  }, []);

  useEffect(() => {
    if (!session?.id) return;
    addLog(`[DraftRoom] SUBSCRIBING to ${activeLeague.id} session ${session.id}`);
    const unsub = subscribeToDraftRoom(
      activeLeague.id,
      session.id,
      (newSession) => {
        addLog(`[REALTIME] event=draft_sessions UPDATE sessionId=${newSession.id} current_pick=${newSession.current_pick_number} current_team_id=${newSession.current_team_id} timer_expires_at=${newSession.timer_expires_at}`);
        
        addLog(`[STATE UPDATE] oldPick=${session?.current_pick_number} newPick=${newSession.current_pick_number}`);
        setSession(newSession);
        addLog('[STATE UPDATE] setSession scheduled');
        
        if (newSession.status === 'COMPLETED') {
           onLeagueUpdated();
        }
      },
      (newPick) => {
        addLog(`[DraftRoom] REALTIME draft_picks INSERT RECEIVED: pick=${newPick.pick_number}`);
        setPicks((prev) => {
          if (prev.some(p => p.id === newPick.id)) return prev;
          return [...prev, newPick].sort((a, b) => a.pick_number - b.pick_number);
        });
      }
    );
    return () => unsub();
  }, [activeLeague.id, session?.id, onLeagueUpdated]);

  const hasProcessedTimeoutRef = useRef(false);

  useEffect(() => {
    if (!session || session.status !== 'IN_PROGRESS' || !session.timer_expires_at) return;

    // Reset guard when session or pick changes
    hasProcessedTimeoutRef.current = false;
    addLog(`[TIMER EFFECT] currentPick=${session.current_pick_number} expiresAt=${session.timer_expires_at} guardReset=true`);

    const updateTimer = () => {
      const expiresAt = new Date(session.timer_expires_at).getTime();
      const diffMs = expiresAt - Date.now();
      const secs = Math.max(0, Math.ceil(diffMs / 1000));
      setRemainingSeconds(secs);
      
      // Log for RENDER requirement
      console.log(`[RENDER] currentPick=${session.current_pick_number} currentTeamId=${session.current_team_id} remainingSeconds=${secs} sessionStatus=${session.status}`);

      if (secs === 0 && !hasProcessedTimeoutRef.current) {
        hasProcessedTimeoutRef.current = true;
        addLog(`[TIMER] sessionId=${session.id} currentPick=${session.current_pick_number} remaining=0`);
        addLog('[TIMER] timeout guard before RPC=true');
        
        addLog(`[RPC] START sessionId=${session.id} currentPick=${session.current_pick_number}`);
        
        autoTimeoutDraftPickInDb(activeLeague.id)
          .then(async () => {
            addLog('[RPC] END result=SUCCESS error=null');
            
            // 3. DATABASE STATE
            const { data: freshSession } = await supabase.from('draft_sessions').select('*').eq('id', session.id).single();
            if (freshSession) {
              addLog(`[DB AFTER RPC] current_pick=${freshSession.current_pick_number}`);
              addLog(`[DB AFTER RPC] current_team_id=${freshSession.current_team_id}`);
              addLog(`[DB AFTER RPC] timer_expires_at=${freshSession.timer_expires_at}`);
              addLog(`[DB AFTER RPC] status=${freshSession.status}`);
            } else {
              addLog('[DB AFTER RPC] NOT FOUND');
            }
          })
          .catch((err) => {
            addLog(`[RPC] END result=ERROR error=${err}`);
            hasProcessedTimeoutRef.current = false; // Reset if error to allow retry
          });
      } else if (secs > 0) {
        hasProcessedTimeoutRef.current = false;
      }
    };

    updateTimer();
    const intId = setInterval(updateTimer, 1000);
    return () => clearInterval(intId);
  }, [session?.timer_expires_at, session?.status, isCommissioner, activeLeague.id]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (session) {
        addLog(`[STATE] session.current_pick=${session.current_pick_number}, session.current_team_id=${session.current_team_id}, session.timer_expires_at=${session.timer_expires_at}`);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [session]);

  const handleStartDraft = async () => {
    if (!isCommissioner) return;
    setIsSubmitting(true);
    try {
      const res = await startDraftSessionInDb(activeLeague.id);
      if (!res.success) {
        setError(res.error || 'Failed to start draft');
      } else {
        await loadData();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start draft');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePick = async (playerId: string) => {
    setIsSubmitting(true);
    setError('');
    const res = await makeDraftPickInDb(activeLeague.id, playerId);
    if (!res.success) {
      setError(res.error || 'Failed to make pick');
    } else {
       setSelectedPlayerId(null);
    }
    setIsSubmitting(false);
  };

  const isMyTurn = session?.status === 'IN_PROGRESS' && teams.find(t => t.id === session.current_team_id)?.manager_id === user?.id;
  const currentTeam = teams.find(t => t.id === session?.current_team_id);

  const availablePlayers = players.filter(p => p.availability === 'ACTIVE' && !picks.some(pk => pk.player_id === p.id));
  const filteredPlayers = availablePlayers.filter(p => 
    p.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    p.role.toLowerCase().includes(searchTerm.toLowerCase())
  );

  if (isLoading) {
    return (
      <div className="fixed inset-0 z-50 bg-slate-950 p-4 overflow-auto">
        <pre className="text-xs text-amber-500 mb-4">{logs.join('\n')}</pre>
        <div className="text-center text-slate-400 font-bold animate-pulse">Loading Draft Room...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Diagnostic Panel */}
      <div className="bg-slate-900 border border-amber-900 p-4 rounded-lg text-xs font-mono text-amber-500 overflow-auto max-h-48">
        <h4 className="font-bold mb-2">DIAGNOSTIC PANEL</h4>
        <pre className="whitespace-pre-wrap">{JSON.stringify(diagState, null, 2)}</pre>
        <div className="mt-2 border-t border-amber-900 pt-2">
          {logs.map((l, i) => <div key={i}>{l}</div>)}
        </div>
      </div>
      
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-slate-900 border border-slate-800 p-6 rounded-2xl shadow-xl">
        <div>
          <h2 className="text-2xl font-black text-slate-100 uppercase tracking-tight flex items-center gap-3">
            <Shield className="w-6 h-6 text-amber-500" />
            {activeLeague.name} <span className="text-amber-500">Snake Draft</span>
          </h2>
          <div className="flex items-center gap-3 mt-2 text-sm font-bold text-slate-400">
             <span>{teams.length} Teams</span>
             <span>•</span>
             <span>{activeLeague.max_squad_size} Rounds</span>
             <span>•</span>
             <span className={session?.status === 'IN_PROGRESS' ? 'text-emerald-400' : ''}>
               {session?.status === 'COMPLETED' ? 'COMPLETED' : session?.status === 'IN_PROGRESS' ? 'IN PROGRESS' : 'UPCOMING'}
             </span>
          </div>
        </div>
        
        {!session && isCommissioner && (
          <button
            onClick={handleStartDraft}
            disabled={isSubmitting || teams.length < 2}
            className="flex items-center gap-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black px-6 py-3 rounded-xl transition-all disabled:opacity-50"
          >
            <Play className="w-5 h-5" />
            START DRAFT
          </button>
        )}
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/30 text-red-400 p-4 rounded-xl flex items-center gap-3 font-bold">
          <AlertCircle className="w-5 h-5" />
          {error}
        </div>
      )}

      {!session && activeLeague.status === 'UPCOMING' && (
        <div className="bg-slate-900 border border-slate-800 p-8 rounded-2xl text-center shadow-xl">
          <h3 className="text-2xl font-black text-slate-100 mb-4 uppercase">Draft Lobby</h3>
          {isCommissioner ? (
            <div className="space-y-4">
              <p className="text-slate-400 font-bold">You are the commissioner. Start the draft when ready.</p>
              <button
                onClick={handleStartDraft}
                disabled={isSubmitting || teams.length < 2}
                className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-black px-8 py-3 rounded-xl transition-all"
              >
                START DRAFT
              </button>
            </div>
          ) : (
            <p className="text-slate-400 font-bold">Waiting for the commissioner to start the draft.</p>
          )}
        </div>
      )}

      {session?.status === 'COMPLETED' && (
        <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 p-8 rounded-2xl text-center">
          <h3 className="text-3xl font-black mb-2 uppercase">Draft Complete!</h3>
          <p className="font-bold opacity-80 mb-6">All rosters are full. The season is now active.</p>
          <button onClick={() => setCurrentTab('roster')} className="bg-emerald-500 text-slate-950 font-black px-8 py-3 rounded-xl hover:bg-emerald-400 transition-all">
            VIEW ROSTERS
          </button>
        </div>
      )}

      {session?.status === 'IN_PROGRESS' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Draft Area */}
          <div className="lg:col-span-2 space-y-6">
             {/* Current Turn Banner */}
             <div className={`p-6 rounded-2xl border flex flex-col sm:flex-row justify-between items-center gap-6 shadow-2xl transition-colors ${
               isMyTurn 
                 ? 'bg-amber-500 border-amber-400 text-slate-950' 
                 : 'bg-slate-900 border-slate-700'
             }`}>
               <div className="flex items-center gap-4">
                 <div className={`w-16 h-16 rounded-full flex items-center justify-center text-2xl font-black ${
                   isMyTurn ? 'bg-slate-950 text-amber-500' : 'bg-slate-800 text-slate-300'
                 }`}>
                   {session.current_pick_number}
                 </div>
                 <div>
                   <div className="text-xs font-black uppercase tracking-wider opacity-80 mb-1">
                     Round {session.current_round} • Pick {session.current_pick_number}
                   </div>
                   <h3 className={`text-2xl font-black truncate max-w-[200px] sm:max-w-[300px] ${isMyTurn ? 'text-slate-950' : 'text-amber-400'}`}>
                     {currentTeam?.team_name || 'Loading...'}
                   </h3>
                   {isMyTurn && (
                     <div className="text-sm font-bold mt-1 uppercase animate-pulse">
                       Your Turn to Pick!
                     </div>
                   )}
                 </div>
               </div>

               <div className="text-center">
                 <div className={`text-5xl font-black font-mono tracking-tighter ${
                   remainingSeconds <= 10 ? (isMyTurn ? 'text-red-600 animate-pulse' : 'text-red-500') : ''
                 }`}>
                   {remainingSeconds}s
                 </div>
                 <div className="text-xs font-bold uppercase tracking-widest opacity-80 mt-1">Remaining</div>
               </div>
             </div>

             {/* Player Search & List */}
             <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col h-[600px]">
               <div className="flex items-center gap-4 mb-6">
                 <h3 className="text-lg font-black text-slate-200">AVAILABLE PLAYERS</h3>
                 <div className="flex-1 relative">
                   <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                   <input
                     type="text"
                     placeholder="Search by name or role..."
                     value={searchTerm}
                     onChange={(e) => setSearchTerm(e.target.value)}
                     className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2 pl-9 pr-4 text-sm font-bold text-slate-200 focus:outline-none focus:border-amber-500 transition-colors"
                   />
                 </div>
               </div>

               <div className="flex-1 overflow-y-auto space-y-2 pr-2">
                 {filteredPlayers.length > 0 ? filteredPlayers.map(player => (
                   <div key={player.id} className="bg-slate-950 border border-slate-800 rounded-xl p-4 flex items-center justify-between hover:border-slate-600 transition-colors">
                     <div>
                       <div className="font-bold text-slate-200">{player.name}</div>
                       <div className="text-xs font-bold text-slate-500 mt-1 flex gap-2">
                         <span className="bg-slate-900 px-2 py-0.5 rounded-md">{player.role}</span>
                         <span className="bg-slate-900 px-2 py-0.5 rounded-md">{player.real_team}</span>
                       </div>
                     </div>
                     
                     {isMyTurn && (
                       <button
                         onClick={() => setSelectedPlayerId(player.id)}
                         className="bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-slate-300 font-bold px-4 py-2 rounded-lg text-sm transition-all"
                       >
                         SELECT
                       </button>
                     )}
                   </div>
                 )) : (
                   <div className="text-center text-slate-500 font-bold py-8">No players found.</div>
                 )}
               </div>
             </div>
          </div>

          {/* Sidebar - Draft Order & Recent Picks */}
          <div className="space-y-6">
            {/* Draft Order */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
              <h3 className="text-sm font-black text-slate-400 uppercase tracking-widest mb-4">Round {session.current_round} Order</h3>
              <div className="space-y-2">
                {session.draft_order.map((teamId, idx) => {
                   const isReverse = session.current_round % 2 === 0;
                   const effectiveIdx = isReverse ? session.draft_order.length - 1 - idx : idx;
                   const isCurrent = effectiveIdx + 1 === ((session.current_pick_number - 1) % session.draft_order.length) + 1;
                   
                   const displayTeamId = session.draft_order[effectiveIdx];
                   const displayTeam = teams.find(tm => tm.id === displayTeamId);

                   return (
                     <div key={`order-${idx}`} className={`flex items-center gap-3 p-3 rounded-xl border ${
                       isCurrent ? 'bg-amber-500/10 border-amber-500/50 text-amber-400' : 'bg-slate-950 border-slate-800 text-slate-400'
                     }`}>
                       <div className="text-xs font-black w-6 text-center">{idx + 1}</div>
                       <div className="font-bold text-sm truncate flex-1">{displayTeam?.team_name}</div>
                       {isCurrent && <ChevronRight className="w-4 h-4 animate-pulse" />}
                     </div>
                   )
                })}
              </div>
            </div>

            {/* Recent Picks */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 h-[350px] flex flex-col">
              <h3 className="text-sm font-black text-slate-400 uppercase tracking-widest mb-4">Recent Picks</h3>
              <div className="flex-1 overflow-y-auto space-y-3 pr-2">
                {[...picks].reverse().slice(0, 10).map(pick => {
                   const p = players.find(pl => pl.id === pick.player_id);
                   const t = teams.find(tm => tm.id === pick.team_id);
                   return (
                     <div key={pick.id} className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                       <div className="text-[10px] font-black text-slate-500 uppercase flex justify-between">
                         <span>#{pick.pick_number} • {t?.team_name}</span>
                         {pick.selection_method === 'AUTO_TIMEOUT' && <span className="text-red-400">AUTO</span>}
                       </div>
                       <div className="font-bold text-sm text-slate-200 mt-1">{p?.name}</div>
                     </div>
                   );
                })}
                {picks.length === 0 && <div className="text-xs text-slate-500 font-bold text-center py-4">No picks yet.</div>}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      {selectedPlayerId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-900 rounded-3xl p-8 max-w-md w-full shadow-2xl border border-slate-700 animate-in fade-in zoom-in-95 duration-200">
            <h2 className="text-2xl font-black text-slate-100 mb-2 uppercase">Confirm Pick</h2>
            <p className="text-slate-400 font-bold text-sm mb-6">Are you sure you want to draft this player?</p>
            
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 mb-8">
               <div className="text-xl font-black text-amber-400">
                 {players.find(p => p.id === selectedPlayerId)?.name}
               </div>
               <div className="text-sm font-bold text-slate-500 mt-1">
                 {players.find(p => p.id === selectedPlayerId)?.role} • {players.find(p => p.id === selectedPlayerId)?.real_team}
               </div>
            </div>

            <div className="flex gap-4">
              <button
                onClick={() => setSelectedPlayerId(null)}
                disabled={isSubmitting}
                className="flex-1 px-4 py-3 rounded-xl font-bold text-slate-300 hover:text-slate-100 bg-slate-800 hover:bg-slate-700 transition-colors"
              >
                CANCEL
              </button>
              <button
                onClick={() => handlePick(selectedPlayerId)}
                disabled={isSubmitting}
                className="flex-1 px-4 py-3 rounded-xl font-black text-slate-950 bg-amber-500 hover:bg-amber-400 transition-colors shadow-lg shadow-amber-500/20 flex justify-center items-center gap-2"
              >
                {isSubmitting ? (
                  <div className="w-5 h-5 border-2 border-slate-950/30 border-t-slate-950 rounded-full animate-spin" />
                ) : (
                  'CONFIRM PICK'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
