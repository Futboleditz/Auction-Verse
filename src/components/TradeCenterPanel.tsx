import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import { ArrowLeftRight, Check, Clock3, Send, X, XCircle } from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  DbTeam,
  DetailedSquadMember,
  JoinedTeamWithManager,
  fetchSquadMembersWithDetailsFromDb,
  fetchTeamsWithManagersFromDb,
  fetchUserTeamInLeagueFromDb,
} from '../lib/db';

type TradeStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'CANCELLED';

type TradeOffer = {
  id: string;
  league_id: string;
  from_team_id: string;
  to_team_id: string;
  offered_player_id: string;
  requested_player_id: string;
  offered_player_name: string;
  requested_player_name: string;
  status: TradeStatus;
  created_at: string;
  responded_at: string | null;
};

interface TradeCenterPanelProps {
  leagueId: string;
  user: SupabaseUser | null;
  enabled: boolean;
}

const clubOf = (player: any) =>
  player?.real_team || player?.realTeam || player?.team_name || player?.club || player?.player_team || 'Unknown Club';

export const TradeCenterPanel: React.FC<TradeCenterPanelProps> = ({ leagueId, user, enabled }) => {
  const [teams, setTeams] = useState<JoinedTeamWithManager[]>([]);
  const [myTeam, setMyTeam] = useState<DbTeam | null>(null);
  const [mySquad, setMySquad] = useState<DetailedSquadMember[]>([]);
  const [targetTeamId, setTargetTeamId] = useState('');
  const [targetSquad, setTargetSquad] = useState<DetailedSquadMember[]>([]);
  const [sendPlayerId, setSendPlayerId] = useState('');
  const [requestPlayerId, setRequestPlayerId] = useState('');
  const [sendClub, setSendClub] = useState('');
  const [requestClub, setRequestClub] = useState('');
  const [offers, setOffers] = useState<TradeOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [allTeams, own] = await Promise.all([
        fetchTeamsWithManagersFromDb(leagueId),
        fetchUserTeamInLeagueFromDb(leagueId, user.id),
      ]);
      setTeams(allTeams);
      setMyTeam(own);
      setMySquad(own ? await fetchSquadMembersWithDetailsFromDb(own.id) : []);

      const { data, error: offersError } = await supabase
        .from('trade_offers')
        .select('*')
        .eq('league_id', leagueId)
        .order('created_at', { ascending: false });
      if (offersError) throw offersError;
      setOffers((data || []) as TradeOffer[]);
    } catch (e: any) {
      setError(e?.message || 'Failed to load trades.');
    } finally {
      setLoading(false);
    }
  }, [leagueId, user?.id]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const channel = supabase
      .channel(`trade-offers-${leagueId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trade_offers', filter: `league_id=eq.${leagueId}` }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [leagueId, load]);

  const otherTeams = useMemo(() => teams.filter((team) => team.id !== myTeam?.id), [teams, myTeam?.id]);
  const teamMap = useMemo(() => new Map(teams.map((team) => [team.id, team])), [teams]);
  const pendingIncoming = useMemo(() => offers.filter((offer) => offer.status === 'PENDING' && offer.to_team_id === myTeam?.id), [offers, myTeam?.id]);
  const pendingOutgoing = useMemo(() => offers.filter((offer) => offer.status === 'PENDING' && offer.from_team_id === myTeam?.id), [offers, myTeam?.id]);
  const history = useMemo(() => offers.filter((offer) => offer.status !== 'PENDING'), [offers]);

  const acceptedThisWeek = useMemo(() => {
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    return offers.filter((offer) => offer.status === 'ACCEPTED' && new Date(offer.responded_at || offer.created_at).getTime() >= weekAgo).length;
  }, [offers]);

  const sendClubs = useMemo(() => Array.from(new Set(mySquad.map(clubOf).filter(Boolean))).sort(), [mySquad]);
  const requestClubs = useMemo(() => Array.from(new Set(targetSquad.map(clubOf).filter(Boolean))).sort(), [targetSquad]);
  const filteredMySquad = useMemo(() => mySquad.filter((player) => !sendClub || clubOf(player) === sendClub), [mySquad, sendClub]);
  const filteredTargetSquad = useMemo(() => targetSquad.filter((player) => !requestClub || clubOf(player) === requestClub), [targetSquad, requestClub]);

  const handleTargetChange = async (teamId: string) => {
    setTargetTeamId(teamId);
    setRequestPlayerId('');
    setRequestClub('');
    setTargetSquad(teamId ? await fetchSquadMembersWithDetailsFromDb(teamId) : []);
  };

  const proposeTrade = async () => {
    setError(null);
    setMessage(null);
    if (!enabled) return setError('Trades are disabled in this league.');
    if (!myTeam) return setError('Your team could not be found.');
    if (!targetTeamId || !sendPlayerId || !requestPlayerId) return setError('Choose a team and both players.');
    if (acceptedThisWeek >= 3) return setError('Weekly trade limit reached: 3 accepted trades.');

    const offered = mySquad.find((player) => player.player_id === sendPlayerId);
    const requested = targetSquad.find((player) => player.player_id === requestPlayerId);
    if (!offered || !requested) return setError('One of the selected players is no longer available.');

    setSubmitting(true);
    const { error: insertError } = await supabase.from('trade_offers').insert({
      league_id: leagueId,
      from_team_id: myTeam.id,
      to_team_id: targetTeamId,
      offered_player_id: offered.player_id,
      requested_player_id: requested.player_id,
      offered_player_name: offered.player_name,
      requested_player_name: requested.player_name,
    });
    setSubmitting(false);
    if (insertError) return setError(insertError.message);

    setMessage('Trade offer sent.');
    setTargetTeamId('');
    setTargetSquad([]);
    setSendPlayerId('');
    setRequestPlayerId('');
    setSendClub('');
    setRequestClub('');
    await load();
  };

  const respond = async (tradeId: string, action: 'ACCEPT' | 'REJECT' | 'CANCEL') => {
    setError(null);
    setMessage(null);
    const { error: rpcError } = await supabase.rpc('respond_trade_offer', { p_trade_id: tradeId, p_action: action });
    if (rpcError) return setError(rpcError.message);
    setMessage(action === 'ACCEPT' ? 'Trade accepted and squads updated.' : action === 'REJECT' ? 'Trade rejected.' : 'Trade cancelled.');
    await load();
  };

  if (!enabled) return <div className="border border-[var(--border)] bg-[var(--main-surface)] p-6 text-sm text-[var(--text-muted)]">Trades are disabled for this auction league.</div>;
  if (!user) return <div className="border border-[var(--border)] bg-[var(--main-surface)] p-6 text-sm text-[var(--text-muted)]">Sign in to use the Trade Center.</div>;
  if (loading) return <div className="h-48 animate-pulse border border-[var(--border)] bg-[var(--main-surface)]" />;

  return (
    <div className="space-y-4">
      <section className="border border-[var(--border)] bg-[var(--main-surface)] p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-[9px] font-black uppercase tracking-[0.12em] text-[var(--accent)]">Trade Center</div>
            <h3 className="mt-1 text-xl font-black text-white">Swap one player for one player.</h3>
            <p className="mt-2 text-sm leading-6 text-[var(--text-secondary)]">Pick a manager, filter each squad by club, then choose the two players. Only the managers involved can see the offer and its history.</p>
          </div>
          <span className="w-fit border border-[var(--border)] bg-[var(--secondary-surface)] px-3 py-2 text-[9px] font-black uppercase tracking-[0.08em] text-[var(--text-muted)]">{acceptedThisWeek}/3 accepted this week</span>
        </div>
      </section>

      {(message || error) && <div className={`border p-3 text-sm ${error ? 'border-red-500/30 bg-red-500/10 text-red-300' : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'}`}>{error || message}</div>}

      <div className="grid gap-4 xl:grid-cols-[1.1fr_.9fr]">
        <section className="border border-[var(--border)] bg-[var(--main-surface)] p-5">
          <div className="text-[9px] font-black uppercase tracking-[0.12em] text-[var(--accent)]">Create offer</div>
          <div className="mt-5 grid gap-4">
            <Field label="1. Trade with">
              <select value={targetTeamId} onChange={(event) => handleTargetChange(event.target.value)} className="input-select">
                <option value="">Select manager/team</option>
                {otherTeams.map((team) => <option key={team.id} value={team.id}>{team.team_name}</option>)}
              </select>
            </Field>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="2. Your player's club">
                <select value={sendClub} onChange={(event) => { setSendClub(event.target.value); setSendPlayerId(''); }} className="input-select">
                  <option value="">All Clubs</option>
                  {sendClubs.map((club) => <option key={club} value={club}>{club}</option>)}
                </select>
              </Field>
              <Field label="3. Opponent player's club">
                <select value={requestClub} onChange={(event) => { setRequestClub(event.target.value); setRequestPlayerId(''); }} disabled={!targetTeamId} className="input-select disabled:opacity-40">
                  <option value="">All Clubs</option>
                  {requestClubs.map((club) => <option key={club} value={club}>{club}</option>)}
                </select>
              </Field>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="4. You send">
                <select value={sendPlayerId} onChange={(event) => setSendPlayerId(event.target.value)} className="input-select">
                  <option value="">Select your player</option>
                  {filteredMySquad.map((player) => <option key={player.player_id} value={player.player_id}>{player.player_name} · {clubOf(player)}</option>)}
                </select>
              </Field>
              <Field label="5. You request">
                <select value={requestPlayerId} onChange={(event) => setRequestPlayerId(event.target.value)} disabled={!targetTeamId} className="input-select disabled:opacity-40">
                  <option value="">Select requested player</option>
                  {filteredTargetSquad.map((player) => <option key={player.player_id} value={player.player_id}>{player.player_name} · {clubOf(player)}</option>)}
                </select>
              </Field>
            </div>

            <button onClick={proposeTrade} disabled={submitting || !targetTeamId || !sendPlayerId || !requestPlayerId} className="inline-flex min-h-[44px] items-center justify-center gap-2 border border-[var(--accent)] bg-[var(--accent)] px-4 text-[10px] font-black uppercase tracking-[0.09em] text-[#080a08] disabled:opacity-35"><Send className="h-4 w-4" />{submitting ? 'Sending...' : 'Send Trade Offer'}</button>
          </div>
        </section>

        <section className="border border-[var(--border)] bg-[var(--main-surface)] p-5">
          <div className="text-[9px] font-black uppercase tracking-[0.12em] text-[var(--accent)]">Pending</div>
          <h3 className="mt-1 text-xl font-black text-white">Incoming & outgoing</h3>
          <p className="mt-2 text-xs leading-5 text-[var(--text-muted)]">Incoming offers need your decision. Outgoing offers can be cancelled before they are accepted.</p>
          <div className="mt-4 space-y-3">
            {pendingIncoming.map((offer) => <TradeCard key={offer.id} offer={offer} direction="incoming" otherTeam={teamMap.get(offer.from_team_id)?.team_name || 'Manager'} onAccept={() => respond(offer.id, 'ACCEPT')} onReject={() => respond(offer.id, 'REJECT')} />)}
            {pendingOutgoing.map((offer) => <TradeCard key={offer.id} offer={offer} direction="outgoing" otherTeam={teamMap.get(offer.to_team_id)?.team_name || 'Manager'} onCancel={() => respond(offer.id, 'CANCEL')} />)}
            {!pendingIncoming.length && !pendingOutgoing.length && <div className="border border-dashed border-[var(--border)] p-4 text-sm text-[var(--text-muted)]">No pending trade offers.</div>}
          </div>
        </section>
      </div>

      <section className="border border-[var(--border)] bg-[var(--main-surface)] p-5">
        <div className="flex items-center justify-between gap-3"><div><div className="text-[9px] font-black uppercase tracking-[0.12em] text-[var(--accent)]">Private</div><h3 className="mt-1 text-xl font-black text-white">Your Trade History</h3></div><Clock3 className="h-5 w-5 text-[var(--accent)]" /></div>
        <p className="mt-2 text-xs leading-5 text-[var(--text-muted)]">Only trade records involving your team are returned by the database.</p>
        <div className="mt-4 space-y-2">
          {history.map((offer) => {
            const outgoing = offer.from_team_id === myTeam?.id;
            const otherTeam = teamMap.get(outgoing ? offer.to_team_id : offer.from_team_id)?.team_name || 'Manager';
            return <div key={offer.id} className="grid gap-2 border border-[var(--border)] p-4 sm:grid-cols-[1fr_auto] sm:items-center"><div><div className="text-sm font-extrabold text-white">{offer.offered_player_name} ↔ {offer.requested_player_name}</div><div className="mt-1 text-[10px] text-[var(--text-muted)]">{outgoing ? 'With' : 'From'} {otherTeam} · {new Date(offer.created_at).toLocaleString()}</div></div><span className={`w-fit border px-2 py-1 text-[9px] font-black uppercase tracking-[0.08em] ${offer.status === 'ACCEPTED' ? 'border-emerald-500/30 text-emerald-300' : offer.status === 'REJECTED' ? 'border-red-500/30 text-red-300' : 'border-[var(--border)] text-[var(--text-muted)]'}`}>{offer.status}</span></div>;
          })}
          {!history.length && <div className="border border-dashed border-[var(--border)] p-4 text-sm text-[var(--text-muted)]">No completed trade history yet.</div>}
        </div>
      </section>

      <style>{`.input-select{min-height:44px;width:100%;border:1px solid var(--border);background:var(--secondary-surface);padding:0 12px;font-size:14px;font-weight:700;color:white;outline:none}.input-select:focus{border-color:color-mix(in srgb,var(--accent) 60%,transparent)}`}</style>
    </div>
  );
};

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => <label><span className="mb-1.5 block text-[9px] font-black uppercase tracking-[0.08em] text-[var(--text-muted)]">{label}</span>{children}</label>;

const TradeCard = ({ offer, direction, otherTeam, onAccept, onReject, onCancel }: { offer: TradeOffer; direction: 'incoming' | 'outgoing'; otherTeam: string; onAccept?: () => void; onReject?: () => void; onCancel?: () => void }) => (
  <div className="border border-[var(--border)] p-4">
    <div className="flex items-start justify-between gap-3"><div><div className="text-[9px] font-black uppercase tracking-[0.1em] text-[var(--accent)]">{direction === 'incoming' ? `From ${otherTeam}` : `To ${otherTeam}`}</div><div className="mt-1 text-sm font-extrabold text-white">{offer.offered_player_name} ↔ {offer.requested_player_name}</div></div><ArrowLeftRight className="h-4 w-4 text-[var(--text-muted)]" /></div>
    <div className="mt-3 flex gap-2">{direction === 'incoming' ? <><button onClick={onAccept} className="inline-flex min-h-[36px] items-center gap-1.5 border border-emerald-500/30 bg-emerald-500/10 px-3 text-[9px] font-black uppercase text-emerald-300"><Check className="h-3.5 w-3.5" /> Accept</button><button onClick={onReject} className="inline-flex min-h-[36px] items-center gap-1.5 border border-red-500/30 bg-red-500/10 px-3 text-[9px] font-black uppercase text-red-300"><XCircle className="h-3.5 w-3.5" /> Reject</button></> : <button onClick={onCancel} className="inline-flex min-h-[36px] items-center gap-1.5 border border-[var(--border)] px-3 text-[9px] font-black uppercase text-[var(--text-secondary)]"><X className="h-3.5 w-3.5" /> Cancel</button>}</div>
  </div>
);
