import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Search, Shuffle, Trash2, UserPlus, Wallet } from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  DetailedSquadMember,
  fetchAvailableWaiverPlayersFromDb,
  fetchLeagueByIdFromDb,
  fetchSquadMembersWithDetailsFromDb,
  fetchWaiverBidsFromDb,
  submitWaiverBidToDb,
} from '../lib/db';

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
  const [clubNames, setClubNames] = useState<Record<string, string>>({});
  const [weeklyLimit, setWeeklyLimit] = useState(4);
  const [waiversEnabled, setWaiversEnabled] = useState(true);
  const [dropPlayer, setDropPlayer] = useState<DetailedSquadMember | null>(null);
  const [addPlayer, setAddPlayer] = useState<any | null>(null);
  const [bidAmount, setBidAmount] = useState(0);
  const [teamSearch, setTeamSearch] = useState('');
  const [teamPos, setTeamPos] = useState('');
  const [teamClub, setTeamClub] = useState('');
  const [unsoldSearch, setUnsoldSearch] = useState('');
  const [unsoldPos, setUnsoldPos] = useState('');
  const [unsoldClub, setUnsoldClub] = useState('');

  const posOptions = sport === 'FOOTBALL' ? ['All', 'GK', 'DEF', 'MID', 'FWD'] : ['All', 'Batter', 'Bowler'];
  const loadBids = () => fetchWaiverBidsFromDb(leagueId, teamId).then((res) => { if (res.data) setBids(res.data); });

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const [league, squad, available] = await Promise.all([
        fetchLeagueByIdFromDb(leagueId),
        fetchSquadMembersWithDetailsFromDb(teamId),
        competitionId ? fetchAvailableWaiverPlayersFromDb(leagueId, competitionId) : Promise.resolve([]),
      ]);
      if (cancelled) return;
      setWeeklyLimit(Math.max(0, Number(league?.weekly_waiver_limit ?? 4)));
      setWaiversEnabled((league as any)?.waivers_enabled !== false);
      setMyTeam(squad);
      setUnsoldPlayers(available);
      const teamIds = Array.from(new Set([
        ...squad.map((p) => p.real_team),
        ...available.map((p: any) => p.team_id),
      ].filter((v): v is string => Boolean(v))));
      if (teamIds.length) {
        const { data } = await supabase.from('football_teams').select('id,name').in('id', teamIds);
        if (!cancelled) {
          const map: Record<string, string> = {};
          (data || []).forEach((row: any) => { map[row.id] = row.name; });
          setClubNames(map);
        }
      }
      await loadBids();
    };
    load();
    return () => { cancelled = true; };
  }, [leagueId, teamId, competitionId]);

  const clubOf = (player: any) => {
    const id = player?.team_id || player?.real_team;
    return clubNames[id] || player?.realTeam || player?.team_name || player?.club || player?.player_team || 'Unknown Club';
  };

  const myClubs = useMemo(() => Array.from(new Set(myTeam.map(clubOf).filter(Boolean))).sort(), [myTeam, clubNames]);
  const availableClubs = useMemo(() => Array.from(new Set(unsoldPlayers.map(clubOf).filter(Boolean))).sort(), [unsoldPlayers, clubNames]);

  const filteredTeam = useMemo(() => myTeam.filter((player) => {
    const matchesSearch = (player.player_name || '').toLowerCase().includes(teamSearch.toLowerCase());
    const matchesPos = teamPos === '' || player.player_role === teamPos;
    const matchesClub = teamClub === '' || clubOf(player) === teamClub;
    return matchesSearch && matchesPos && matchesClub;
  }), [myTeam, teamSearch, teamPos, teamClub, clubNames]);

  const filteredUnsold = useMemo(() => unsoldPlayers.filter((player) => {
    const matchesSearch = (player.name || '').toLowerCase().includes(unsoldSearch.toLowerCase());
    const matchesPos = unsoldPos === '' || player.position === unsoldPos;
    const matchesClub = unsoldClub === '' || clubOf(player) === unsoldClub;
    return matchesSearch && matchesPos && matchesClub;
  }), [unsoldPlayers, unsoldSearch, unsoldPos, unsoldClub, clubNames]);

  const pendingCount = bids.filter((bid) => bid.status === 'PENDING').length;

  const handleBid = async () => {
    if (!waiversEnabled) return alert('Waivers are disabled in this league.');
    if (!dropPlayer || !addPlayer) return alert('Choose one player to drop and one player to add.');
    if (bidAmount <= 0) return alert('Enter a waiver bid greater than 0.');
    if (bidAmount > budget) return alert('This bid is higher than your remaining waiver budget.');
    if (weeklyLimit > 0 && pendingCount >= weeklyLimit) return alert(`Maximum ${weeklyLimit} active waiver claims are allowed.`);
    if ((dropPlayer.player_id || dropPlayer.id) === addPlayer.id) return alert('You cannot drop and add the same player.');

    const res = await submitWaiverBidToDb(leagueId, teamId, addPlayer.id, dropPlayer.player_id || dropPlayer.id, bidAmount);
    if (!res.error) {
      setDropPlayer(null);
      setAddPlayer(null);
      setBidAmount(0);
      await loadBids();
      alert('Waiver claim submitted.');
    } else {
      alert(res.error.message || 'Failed to place waiver claim.');
    }
  };

  if (!waiversEnabled) return <div className="border border-[var(--border)] bg-[var(--main-surface)] p-6 text-sm text-[var(--text-muted)]">Waivers are disabled by the commissioner for this league.</div>;

  return (
    <div className="space-y-4">
      <section className="border border-[var(--border)] bg-[var(--main-surface)] p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-[9px] font-black uppercase tracking-[0.14em] text-[var(--accent)]"><Shuffle className="h-4 w-4" /> Waiver Center</div>
            <h3 className="mt-2 text-xl font-black text-white">Replace a player using your waiver budget.</h3>
            <p className="mt-1 text-sm leading-6 text-[var(--text-secondary)]">Choose who leaves, choose a replacement, then submit a blind bid. Active-claim limit: {weeklyLimit === 0 ? 'Unlimited' : weeklyLimit}.</p>
          </div>
          <div className="flex items-center gap-2 border border-[var(--border)] bg-[var(--secondary-surface)] px-4 py-3"><Wallet className="h-4 w-4 text-[var(--accent)]" /><div><div className="text-[8px] font-black uppercase tracking-[0.1em] text-[var(--text-muted)]">Waiver budget</div><div className="text-lg font-black text-white">{budget} CR</div></div></div>
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-[1fr_1fr_340px]">
        <PlayerPanel title="1. Choose player to drop" description="This player leaves your squad if the claim wins." search={teamSearch} setSearch={setTeamSearch} position={teamPos} setPosition={setTeamPos} club={teamClub} setClub={setTeamClub} clubs={myClubs} positions={posOptions}>
          {filteredTeam.map((player) => <button key={player.id} onClick={() => setDropPlayer(player)} className={`w-full border p-3 text-left transition ${dropPlayer?.id === player.id ? 'border-amber-400 bg-amber-400/10' : 'border-[var(--border)] bg-[var(--secondary-surface)] hover:border-white/20'}`}><div className="flex items-center justify-between gap-3"><div className="min-w-0"><div className="truncate text-sm font-black text-white">{player.player_name}</div><div className="mt-1 text-[9px] font-bold uppercase tracking-[0.08em] text-[var(--text-muted)]">{clubOf(player)} · {player.player_role}</div></div>{dropPlayer?.id === player.id && <Trash2 className="h-4 w-4 text-amber-400" />}</div></button>)}
          {!filteredTeam.length && <Empty text="No squad players match these filters." />}
        </PlayerPanel>

        <PlayerPanel title="2. Choose replacement" description="Filter by club first, then position or player name." search={unsoldSearch} setSearch={setUnsoldSearch} position={unsoldPos} setPosition={setUnsoldPos} club={unsoldClub} setClub={setUnsoldClub} clubs={availableClubs} positions={posOptions}>
          {filteredUnsold.map((player) => <button key={player.id} onClick={() => setAddPlayer(player)} className={`w-full border p-3 text-left transition ${addPlayer?.id === player.id ? 'border-emerald-400 bg-emerald-400/10' : 'border-[var(--border)] bg-[var(--secondary-surface)] hover:border-white/20'}`}><div className="flex items-center justify-between gap-3"><div className="min-w-0"><div className="truncate text-sm font-black text-white">{player.name}</div><div className="mt-1 text-[9px] font-bold uppercase tracking-[0.08em] text-[var(--text-muted)]">{clubOf(player)} · {player.position}</div></div>{addPlayer?.id === player.id && <UserPlus className="h-4 w-4 text-emerald-400" />}</div></button>)}
          {!filteredUnsold.length && <Empty text="No available players match these filters." />}
        </PlayerPanel>

        <aside className="space-y-4">
          <section className="border border-[var(--border)] bg-[var(--main-surface)] p-5">
            <div className="text-[9px] font-black uppercase tracking-[0.12em] text-[var(--accent)]">3. Confirm claim</div>
            <div className="mt-4 space-y-3"><Selection label="Drop" value={dropPlayer?.player_name || 'Choose from your squad'} tone="amber" /><div className="flex justify-center"><ArrowRight className="h-4 w-4 text-[var(--text-muted)]" /></div><Selection label="Add" value={addPlayer?.name || 'Choose an available player'} tone="emerald" /><label className="block"><span className="mb-2 block text-[9px] font-black uppercase tracking-[0.1em] text-[var(--text-muted)]">Blind bid (CR)</span><input type="number" min="1" max={budget} value={bidAmount || ''} onChange={(e) => setBidAmount(Number(e.target.value))} placeholder="Enter bid" className="min-h-[44px] w-full border border-[var(--border)] bg-[var(--secondary-surface)] px-3 text-sm font-black text-white outline-none focus:border-[var(--accent)]/60" /></label><button onClick={handleBid} className="min-h-[44px] w-full bg-[var(--accent)] px-4 text-[10px] font-black uppercase tracking-[0.09em] text-[#080a08]">Submit Waiver Claim</button></div>
          </section>
          <section className="border border-[var(--border)] bg-[var(--main-surface)] p-5"><div className="flex items-center justify-between gap-3"><div className="text-[9px] font-black uppercase tracking-[0.12em] text-white">Your Waiver History</div><span className="text-[9px] font-black text-[var(--text-muted)]">{bids.length} claims</span></div><div className="mt-4 max-h-[320px] space-y-2 overflow-y-auto">{bids.map((bid) => <div key={bid.id} className="border border-[var(--border)] bg-[var(--secondary-surface)] p-3"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><div className="truncate text-xs font-black text-white">{bid.football_players_drop?.name || 'Player'} → {bid.football_players_add?.name || 'Player'}</div><div className="mt-1 text-[9px] font-bold uppercase tracking-[0.08em] text-[var(--text-muted)]">{new Date(bid.created_at).toLocaleDateString()} · {bid.status}</div></div><div className="shrink-0 text-xs font-black text-[var(--accent)]">{bid.bid_amount} CR</div></div></div>)}{!bids.length && <Empty text="You have not submitted a waiver claim yet." />}</div></section>
        </aside>
      </div>
    </div>
  );
};

const PlayerPanel = ({ title, description, search, setSearch, position, setPosition, club, setClub, clubs, positions, children }: any) => <section className="border border-[var(--border)] bg-[var(--main-surface)] p-4 sm:p-5"><h4 className="text-sm font-black text-white">{title}</h4><p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">{description}</p><div className="mt-4 space-y-2"><select value={club} onChange={(e) => setClub(e.target.value)} className="min-h-[42px] w-full border border-[var(--border)] bg-[var(--secondary-surface)] px-3 text-xs font-bold text-white outline-none"><option value="">All Clubs</option>{clubs.map((item: string) => <option key={item} value={item}>{item}</option>)}</select><div className="grid grid-cols-[1fr_auto] gap-2"><label className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search player..." className="min-h-[42px] w-full border border-[var(--border)] bg-[var(--secondary-surface)] pl-9 pr-3 text-xs font-semibold text-white outline-none" /></label><select value={position} onChange={(e) => setPosition(e.target.value)} className="border border-[var(--border)] bg-[var(--secondary-surface)] px-3 text-xs font-bold text-white outline-none">{positions.map((item: string) => <option key={item} value={item === 'All' ? '' : item}>{item}</option>)}</select></div></div><div className="mt-4 max-h-[430px] space-y-2 overflow-y-auto">{children}</div></section>;
const Selection = ({ label, value, tone }: { label: string; value: string; tone: 'amber' | 'emerald' }) => <div className={`border p-3 ${tone === 'amber' ? 'border-amber-500/25 bg-amber-500/[0.08]' : 'border-emerald-500/25 bg-emerald-500/[0.08]'}`}><div className="text-[8px] font-black uppercase tracking-[0.1em] text-[var(--text-muted)]">{label}</div><div className="mt-1 text-sm font-black text-white">{value}</div></div>;
const Empty = ({ text }: { text: string }) => <div className="border border-dashed border-[var(--border)] p-4 text-center text-xs text-[var(--text-muted)]">{text}</div>;
