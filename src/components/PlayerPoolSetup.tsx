import React, { useEffect, useMemo, useState } from 'react';
import { Check, Search, ShieldCheck, Users } from 'lucide-react';
import { supabase } from '../lib/supabase';

type PlayerRow = {
  id: string;
  name: string;
  position: string | null;
  team_id: string | null;
};

type TeamRow = {
  id: string;
  name: string;
};

interface PlayerPoolSetupProps {
  leagueId: string;
  competitionId: string;
  userId: string;
  locked?: boolean;
  onSaved?: (count: number) => void;
  onCountChange?: (count: number) => void;
}

export const PlayerPoolSetup: React.FC<PlayerPoolSetupProps> = ({
  leagueId,
  competitionId,
  userId,
  locked = false,
  onSaved,
  onCountChange,
}) => {
  const [players, setPlayers] = useState<PlayerRow[]>([]);
  const [teams, setTeams] = useState<TeamRow[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [savedCount, setSavedCount] = useState(0);
  const [search, setSearch] = useState('');
  const [position, setPosition] = useState('ALL');
  const [clubFilter, setClubFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        // Load the canonical clubs for this competition/season first. Player counts
        // must come from these selected clubs directly, not from stale historical
        // competition memberships (e.g. UCL qualifying-round players).
        const { data: teamData, error: teamError } = await supabase
          .from('football_teams')
          .select('id,name,football_team_competitions!inner(competition_id,season)')
          .eq('football_team_competitions.competition_id', competitionId)
          .eq('football_team_competitions.season', '2026/27')
          .order('name');
        if (teamError) throw teamError;

        const loadedTeams = (teamData || []) as unknown as TeamRow[];
        const teamIds = loadedTeams.map((team) => team.id);

        const [playerResult, poolResult] = await Promise.all([
          teamIds.length
            ? supabase
                .from('football_players')
                .select('id,name,position,team_id')
                .in('team_id', teamIds)
                .eq('in_current_squad', true)
                .order('name')
            : Promise.resolve({ data: [] as any[], error: null } as any),
          supabase.from('league_player_pool').select('player_id').eq('league_id', leagueId),
        ]);

        if (playerResult.error) throw playerResult.error;
        if (poolResult.error) throw poolResult.error;
        if (cancelled) return;

        const loadedPlayers = (playerResult.data || []) as unknown as PlayerRow[];
        const loadedPlayerIds = new Set(loadedPlayers.map((p) => p.id));
        // Ignore saved IDs that no longer belong to the current competition pool.
        const savedIds = new Set((poolResult.data || []).map((row: any) => row.player_id).filter((id: string) => loadedPlayerIds.has(id)));

        setTeams(loadedTeams);
        setPlayers(loadedPlayers);
        setSavedCount(savedIds.size);
        onCountChange?.(savedIds.size);
        setSelected(savedIds.size > 0 ? savedIds : new Set(loadedPlayers.map((p) => p.id)));
      } catch (e: any) {
        if (!cancelled) setError(e?.message || 'Failed to load the competition player pool.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [competitionId, leagueId, onCountChange]);

  const teamName = useMemo(() => new Map(teams.map((team) => [team.id, team.name])), [teams]);
  const positions = useMemo(() => Array.from(new Set(players.map((p) => p.position).filter(Boolean) as string[])).sort(), [players]);

  const visiblePlayers = useMemo(() => players.filter((player) => {
    const matchesSearch = !search || player.name.toLowerCase().includes(search.toLowerCase());
    const matchesPosition = position === 'ALL' || player.position === position;
    const matchesClub = clubFilter === 'ALL' || player.team_id === clubFilter;
    return matchesSearch && matchesPosition && matchesClub;
  }), [players, search, position, clubFilter]);

  const selectedClubCount = useMemo(() => teams.filter((team) => {
    const clubPlayers = players.filter((player) => player.team_id === team.id);
    return clubPlayers.length > 0 && clubPlayers.every((player) => selected.has(player.id));
  }).length, [players, selected, teams]);

  const togglePlayer = (playerId: string) => {
    if (locked) return;
    setMessage(null);
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(playerId)) next.delete(playerId);
      else next.add(playerId);
      return next;
    });
  };

  const setClubSelected = (teamId: string, shouldSelect: boolean) => {
    if (locked) return;
    setMessage(null);
    const clubPlayerIds = players.filter((player) => player.team_id === teamId).map((player) => player.id);
    setSelected((prev) => {
      const next = new Set(prev);
      clubPlayerIds.forEach((id) => shouldSelect ? next.add(id) : next.delete(id));
      return next;
    });
  };

  const selectAll = () => {
    if (!locked) setSelected(new Set(players.map((player) => player.id)));
  };

  const clearAll = () => {
    if (!locked) setSelected(new Set());
  };

  const savePool = async () => {
    if (locked || saving) return;
    if (selected.size === 0) {
      setError('Select at least one player before saving the pool.');
      return;
    }
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const { error: deleteError } = await supabase.from('league_player_pool').delete().eq('league_id', leagueId);
      if (deleteError) throw deleteError;

      const rows = Array.from(selected).map((playerId) => ({
        league_id: leagueId,
        player_id: playerId,
        selected_by: userId,
      }));

      for (let i = 0; i < rows.length; i += 250) {
        const { error: insertError } = await supabase.from('league_player_pool').insert(rows.slice(i, i + 250));
        if (insertError) throw insertError;
      }

      setSavedCount(selected.size);
      onCountChange?.(selected.size);
      onSaved?.(selected.size);
      setMessage(`Player pool saved with ${selected.size} players.`);
    } catch (e: any) {
      setError(e?.message || 'Failed to save the player pool.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="h-44 animate-pulse rounded-2xl border border-slate-800 bg-slate-950/70" />;
  }

  return (
    <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.12em] text-amber-400">
            <Users className="h-4 w-4" /> Player Pool Setup
          </div>
          <h3 className="mt-1 text-lg font-black text-white">Choose who can enter this auction</h3>
          <p className="mt-1 max-w-xl text-xs leading-5 text-slate-400">Select entire clubs in one tap, then fine-tune individual players. Only this saved list can appear in the auction.</p>
        </div>
        <div className={`w-fit rounded-lg border px-3 py-2 text-xs font-black ${savedCount > 0 ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border-amber-500/30 bg-amber-500/10 text-amber-300'}`}>
          {savedCount > 0 ? `${savedCount} saved` : 'Not saved yet'}
        </div>
      </div>

      {error && <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">{error}</div>}
      {message && <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">{message}</div>}

      <div>
        <div className="mb-2 flex items-center justify-between gap-3">
          <span className="text-[10px] font-black uppercase tracking-[0.1em] text-slate-400">Select clubs</span>
          <div className="flex gap-2 text-[10px] font-bold">
            <button type="button" onClick={selectAll} disabled={locked} className="text-amber-400 disabled:opacity-40">Select all</button>
            <button type="button" onClick={clearAll} disabled={locked} className="text-slate-400 disabled:opacity-40">Clear</button>
          </div>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-none">
          {teams.map((team) => {
            const clubPlayers = players.filter((player) => player.team_id === team.id);
            const selectedCount = clubPlayers.filter((player) => selected.has(player.id)).length;
            const allSelected = clubPlayers.length > 0 && selectedCount === clubPlayers.length;
            return (
              <button
                key={team.id}
                type="button"
                disabled={locked || clubPlayers.length === 0}
                onClick={() => setClubSelected(team.id, !allSelected)}
                className={`min-w-max rounded-xl border px-3 py-2 text-left transition ${allSelected ? 'border-amber-500 bg-amber-500/10 text-amber-300' : selectedCount > 0 ? 'border-slate-600 bg-slate-900 text-white' : 'border-slate-800 bg-slate-900 text-slate-500'} disabled:opacity-50`}
              >
                <div className="text-xs font-extrabold">{team.name}</div>
                <div className="mt-0.5 text-[10px]">{selectedCount}/{clubPlayers.length} players</div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-[1fr_160px_180px]">
        <div className="relative">
          <Search className="absolute left-3 top-3.5 h-4 w-4 text-slate-500" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search player..." className="w-full rounded-xl border border-slate-800 bg-slate-900 py-3 pl-9 pr-3 text-xs font-semibold text-white outline-none focus:border-amber-500" />
        </div>
        <select value={position} onChange={(e) => setPosition(e.target.value)} className="rounded-xl border border-slate-800 bg-slate-900 px-3 py-3 text-xs font-bold text-white outline-none">
          <option value="ALL">All positions</option>
          {positions.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
        <select value={clubFilter} onChange={(e) => setClubFilter(e.target.value)} className="rounded-xl border border-slate-800 bg-slate-900 px-3 py-3 text-xs font-bold text-white outline-none">
          <option value="ALL">All clubs</option>
          {teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
        </select>
      </div>

      <div className="max-h-[300px] overflow-y-auto rounded-xl border border-slate-800 bg-slate-900/60">
        {visiblePlayers.map((player) => {
          const isSelected = selected.has(player.id);
          return (
            <button key={player.id} type="button" disabled={locked} onClick={() => togglePlayer(player.id)} className="grid w-full grid-cols-[28px_1fr_auto] items-center gap-3 border-b border-slate-800 px-3 py-3 text-left last:border-b-0 disabled:cursor-default">
              <span className={`flex h-6 w-6 items-center justify-center rounded-md border ${isSelected ? 'border-amber-500 bg-amber-500 text-slate-950' : 'border-slate-700 bg-slate-950 text-transparent'}`}><Check className="h-4 w-4" /></span>
              <span className="min-w-0"><span className="block truncate text-sm font-extrabold text-white">{player.name}</span><span className="block truncate text-[10px] text-slate-500">{teamName.get(player.team_id || '') || 'Unknown club'}</span></span>
              <span className="text-[10px] font-black uppercase text-slate-400">{player.position || 'N/A'}</span>
            </button>
          );
        })}
        {visiblePlayers.length === 0 && <div className="p-6 text-center text-xs text-slate-500">No players match these filters.</div>}
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-900 p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-xs text-slate-400"><strong className="text-white">{selected.size}</strong> players selected · <strong className="text-white">{selectedClubCount}</strong> full clubs selected</div>
        <button type="button" onClick={savePool} disabled={locked || saving || selected.size === 0} className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-xs font-black text-slate-950 disabled:opacity-40">
          <ShieldCheck className="h-4 w-4" /> {saving ? 'Saving...' : savedCount > 0 ? 'Update Player Pool' : 'Save Player Pool'}
        </button>
      </div>

      {locked && <div className="text-[11px] text-slate-500">The player pool is locked because this auction has already started.</div>}
    </section>
  );
};
