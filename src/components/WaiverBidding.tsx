import React, { useState, useEffect, useMemo } from 'react';
import { Shuffle, Search, AlertCircle, Trash2, UserPlus } from 'lucide-react';
import { submitWaiverBidToDb, fetchWaiverBidsFromDb, fetchSquadMembersWithDetailsFromDb, fetchAvailableWaiverPlayersFromDb, fetchSoldPlayerIdsInLeagueFromDb } from '../lib/db';
import { DetailedSquadMember } from '../lib/db';

interface WaiverBiddingProps {
  leagueId: string;
  teamId: string;
  budget: number;
  competitionId: string;
  sport: string;
}

export const WaiverBidding: React.FC<WaiverBiddingProps> = ({ leagueId, teamId, budget, competitionId, sport }) => {
  const [bids, setBids] = useState<any[]>([]);
  const [myTeam, setMyTeam] = useState<DetailedSquadMember[]>([]);
  const [unsoldPlayers, setUnsoldPlayers] = useState<any[]>([]);
  const [soldPlayerIds, setSoldPlayerIds] = useState<string[]>([]);
  
  const [dropPlayer, setDropPlayer] = useState<DetailedSquadMember | null>(null);
  const [addPlayer, setAddPlayer] = useState<any | null>(null);
  const [bidAmount, setBidAmount] = useState<number>(0);

  const [teamSearch, setTeamSearch] = useState('');
  const [teamPos, setTeamPos] = useState('');
  const [unsoldSearch, setUnsoldSearch] = useState('');
  const [unsoldPos, setUnsoldPos] = useState('');

  const posOptions = sport === 'FOOTBALL' ? ['All', 'GK', 'DEF', 'MID', 'FWD'] : ['All', 'Batter', 'Bowler'];

  useEffect(() => {
    fetchWaiverBidsFromDb(leagueId, teamId).then((res) => { if (res.data) setBids(res.data); });
    
    fetchSquadMembersWithDetailsFromDb(teamId).then(setMyTeam);

    if (competitionId) {
        fetchAvailableWaiverPlayersFromDb(leagueId, competitionId).then(setUnsoldPlayers);
    }
    fetchSoldPlayerIdsInLeagueFromDb(leagueId).then(setSoldPlayerIds);
  }, [leagueId, teamId, competitionId]);

  const filteredTeam = useMemo(() => myTeam.filter(p => 
    p.player_name.toLowerCase().includes(teamSearch.toLowerCase()) && 
    (teamPos === '' || p.player_role === teamPos)
  ), [myTeam, teamSearch, teamPos]);

  const filteredUnsold = useMemo(() => unsoldPlayers.filter(p => 
    p.name.toLowerCase().includes(unsoldSearch.toLowerCase()) &&
    (unsoldPos === '' || p.position === unsoldPos)
  ), [unsoldPlayers, unsoldSearch, unsoldPos]);

  const handleBid = async () => {
    if (!dropPlayer || !addPlayer) return alert('Select players to drop and add');
    if (bidAmount <= 0) return alert('Bid must be greater than 0');
    if (bidAmount > budget) return alert('Bid exceeds budget');
    
    // Check max 4 claims
    if (bids.length >= 4) return alert('Maximum 4 waiver claims allowed per week');
    
    // Ensure drop/add are different
    if (dropPlayer.id === addPlayer.id) return alert('Cannot drop and add the same player');

    const res = await submitWaiverBidToDb(leagueId, teamId, addPlayer.id, dropPlayer.player_id || dropPlayer.id, bidAmount);
    
    if (!res.error) {
      alert('Bid placed successfully');
      setDropPlayer(null);
      setAddPlayer(null);
      setBidAmount(0);
      fetchWaiverBidsFromDb(leagueId, teamId).then((res) => { if (res.data) setBids(res.data); });
    } else {
      console.error('[WaiverBidding] Failed to place bid:', res.error);
      alert(res.error.message || 'Failed to place bid');
    }
  };

  return (
    <div className="space-y-4">
        {/* Diagnostics */}
        <div className="bg-slate-900 p-4 rounded-xl text-xs text-slate-500 font-mono">
            teamId: {teamId} | mySquadCount: {myTeam.length} | eligiblePoolCount: {unsoldPlayers.length} | ownedLeagueCount: {soldPlayerIds.length} | availableWaiverCount: {filteredUnsold.length}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Col 1: My Team */}
          <div className="bg-slate-950 border border-slate-800 rounded-3xl p-6 flex flex-col gap-4">
            <h3 className="text-sm font-black text-slate-100">My Team (Select DROP)</h3>
            <div className="flex gap-2">
                <input placeholder="Search..." value={teamSearch} onChange={e => setTeamSearch(e.target.value)} className="bg-slate-900 rounded-xl p-2 text-xs text-slate-100 border border-slate-800 w-full" />
                <select value={teamPos} onChange={e => setTeamPos(e.target.value)} className="bg-slate-900 rounded-xl p-2 text-xs text-slate-100 border border-slate-800">
                    {posOptions.map(p => <option key={p} value={p === 'All' ? '' : p}>{p}</option>)}
                </select>
            </div>
            <div className="space-y-2 overflow-y-auto max-h-[400px]">
                {filteredTeam.map(p => (
                    <button key={p.id} onClick={() => setDropPlayer(p)} className={`w-full p-3 rounded-xl border text-left flex items-center justify-between ${dropPlayer?.id === p.id ? 'bg-amber-500/20 border-amber-500' : 'bg-slate-900 border-slate-800'}`}>
                        <div>
                            <p className="font-bold text-slate-100 text-sm">{p.player_name}</p>
                            <p className="text-xs text-slate-400">{p.player_role}</p>
                        </div>
                        {dropPlayer?.id === p.id && <Trash2 className="w-4 h-4 text-amber-500" />}
                    </button>
                ))}
                {filteredTeam.length === 0 && <p className="text-slate-500 text-xs text-center p-4">No players found.</p>}
            </div>
          </div>

          {/* Col 2: Unsold Pool */}
          <div className="bg-slate-950 border border-slate-800 rounded-3xl p-6 flex flex-col gap-4">
            <h3 className="text-sm font-black text-slate-100">Unsold Pool (Select ADD)</h3>
            <div className="flex gap-2">
                <input placeholder="Search..." value={unsoldSearch} onChange={e => setUnsoldSearch(e.target.value)} className="bg-slate-900 rounded-xl p-2 text-xs text-slate-100 border border-slate-800 w-full" />
                <select value={unsoldPos} onChange={e => setUnsoldPos(e.target.value)} className="bg-slate-900 rounded-xl p-2 text-xs text-slate-100 border border-slate-800">
                    {posOptions.map(p => <option key={p} value={p === 'All' ? '' : p}>{p}</option>)}
                </select>
            </div>
            <div className="space-y-2 overflow-y-auto max-h-[400px]">
                {filteredUnsold.map(p => (
                    <button key={p.id} onClick={() => setAddPlayer(p)} className={`w-full p-3 rounded-xl border text-left flex items-center justify-between ${addPlayer?.id === p.id ? 'bg-emerald-500/20 border-emerald-500' : 'bg-slate-900 border-slate-800'}`}>
                        <div>
                            <p className="font-bold text-slate-100 text-sm">{p.name}</p>
                            <p className="text-xs text-slate-400">{p.position}</p>
                        </div>
                        {addPlayer?.id === p.id && <UserPlus className="w-4 h-4 text-emerald-500" />}
                    </button>
                ))}
                {filteredUnsold.length === 0 && <p className="text-slate-500 text-xs text-center p-4">No players found.</p>}
            </div>
          </div>

          {/* Col 3: Claim */}
          <div className="bg-slate-950 border border-slate-800 rounded-3xl p-6 space-y-6 flex flex-col">
            <h3 className="text-sm font-black text-slate-100">Waiver Claim</h3>
            <div className="space-y-4 flex-grow">
                <div className={`p-4 rounded-xl border ${dropPlayer ? 'bg-amber-950/20 border-amber-800' : 'bg-slate-900 border-slate-800'}`}>
                    <p className="text-xs text-slate-400">DROP:</p>
                    <p className="font-bold text-slate-100">{dropPlayer?.player_name || 'Select player to drop'}</p>
                </div>
                <div className={`p-4 rounded-xl border ${addPlayer ? 'bg-emerald-950/20 border-emerald-800' : 'bg-slate-900 border-slate-800'}`}>
                    <p className="text-xs text-slate-400">ADD:</p>
                    <p className="font-bold text-slate-100">{addPlayer?.name || 'Select player to add'}</p>
                </div>
                <div className="p-4 bg-slate-900 rounded-xl border border-slate-800">
                    <p className="text-xs text-slate-400">Waiver Budget:</p>
                    <p className="font-black text-lg text-slate-100">{budget} CR</p>
                </div>
            </div>
            <input type="number" value={bidAmount} onChange={(e) => setBidAmount(Number(e.target.value))} className="w-full bg-slate-900 p-3 rounded-xl border border-slate-800 text-slate-100" placeholder="Bid Amount (CR)" />
            <button onClick={handleBid} className="w-full bg-amber-500 text-slate-950 font-black p-3 rounded-xl hover:bg-amber-400 transition-colors">Place Waiver Bid</button>
            
            <div className="border-t border-slate-800 pt-4 mt-2">
                <h3 className="text-xs font-black text-slate-400 mb-2 uppercase tracking-wider">History</h3>
                 <div className="space-y-2 max-h-[200px] overflow-y-auto">
                     {bids.map(b => (
                        <div key={b.id} className="text-xs text-slate-300 flex justify-between items-center py-1">
                            <div className="flex flex-col">
                                <span className="font-bold">IN: {b.football_players_add?.name || 'Unknown'}</span>
                                <span className="text-slate-500">OUT: {b.football_players_drop?.name || 'None'}</span>
                                <span className="text-[10px] text-slate-600">{new Date(b.created_at).toLocaleDateString()} - {b.status}</span>
                            </div>
                            <span className="font-bold text-amber-500">{b.bid_amount} CR</span>
                        </div>
                     ))}
                    {bids.length === 0 && <p className="text-slate-600 text-xs">No active bids.</p>}
                 </div>
            </div>
          </div>
        </div>
    </div>
  );
};
