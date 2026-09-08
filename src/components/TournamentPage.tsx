import React, { useEffect, useMemo, useState } from 'react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import { ArrowLeft, BookOpen, CalendarDays, Gavel, LogIn, Plus, Radio, Trophy, Users } from 'lucide-react';
import { DbLeague } from '../lib/db';
import { supabase } from '../lib/supabase';

export type TournamentSelection = {
  id: string;
  name: string;
  seasonLabel: string | null;
  status: 'LIVE' | 'UPCOMING' | 'COMPLETED';
  isLaunchAvailable: boolean;
};

interface TournamentPageProps {
  tournament: TournamentSelection;
  user: SupabaseUser | null;
  onBack: () => void;
  onCreateLeague: () => void;
  onJoinLeague: () => void;
  setCurrentTab: (tab: string) => void;
  setActiveLeagueId: (id: string) => void;
}

type MainTab = 'auctions' | 'drafts' | 'fantasy' | 'rules';
type AuctionSubTab = 'yours' | 'active';
type FixtureBucket = 'live' | 'upcoming' | 'completed';
type LivePerson = { id?: number | string; name?: string; position?: string | null; shirtNumber?: number | null; player?: LivePerson };
type LiveSubstitution = {
  teamSide?: 'home' | 'away' | null;
  minute?: number | null;
  injuryTime?: number | null;
  playerOut?: LivePerson | null;
  playerIn?: LivePerson | null;
};

type Fixture = {
  id: string;
  home_team_id: string;
  away_team_id: string;
  match_date: string;
  status: string;
  gameweek: number | null;
  round_label: string | null;
  home_score: number | null;
  away_score: number | null;
  match_minute: number | null;
  injury_time: number | null;
  venue: string | null;
  home_formation: string | null;
  away_formation: string | null;
  home_lineup: LivePerson[] | null;
  away_lineup: LivePerson[] | null;
  home_bench: LivePerson[] | null;
  away_bench: LivePerson[] | null;
  substitutions: LiveSubstitution[] | null;
  live_data_last_synced_at: string | null;
};

type FantasyRow = { player_id: string; name: string; club: string; points: number };

const statusClass: Record<TournamentSelection['status'], string> = {
  LIVE: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400',
  UPCOMING: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  COMPLETED: 'border-[#17305e] bg-[#071a3a] text-[#a8b4ca]',
};

const LIVE_STATUSES = ['LIVE', 'IN_PLAY', 'PAUSED', 'HALFTIME', '1H', '2H', 'ET', 'EXTRA_TIME', 'PENALTY_SHOOTOUT'];
const COMPLETED_STATUSES = ['FINISHED', 'COMPLETED', 'FT', 'AET', 'PEN', 'ENDED', 'MATCH FINISHED', 'AWARDED'];
const NON_PLAYED_STATUSES = ['POSTPONED', 'SUSPENDED', 'CANCELLED'];

const person = (value: LivePerson | null | undefined): LivePerson => value?.player || value || {};
const personName = (value: LivePerson | null | undefined) => person(value).name || 'Player';
const personKey = (value: LivePerson | null | undefined) => String(person(value).id ?? personName(value));

const matchMinuteLabel = (fixture: Fixture) => {
  if (!fixture.match_minute) return 'LIVE';
  return fixture.injury_time && fixture.injury_time > 0
    ? `${fixture.match_minute}+${fixture.injury_time}'`
    : `${fixture.match_minute}'`;
};

const formatIstKickoffTime = (matchDate: string) => `${new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(matchDate))} IST`;
const formatIstKickoffDate = (matchDate: string) => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(matchDate));

const formationRows = (formation: string | null, playerCount: number) => {
  const parsed = (formation || '').split('-').map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0);
  const out = parsed.length ? [1, ...parsed] : [1, 4, 4, 2];
  const total = out.reduce((sum, n) => sum + n, 0);
  if (total !== playerCount && playerCount > 0) {
    if (playerCount === 11) return out;
    return [playerCount];
  }
  return out;
};

const currentOnField = (lineup: LivePerson[] | null, substitutions: LiveSubstitution[] | null, side: 'home' | 'away') => {
  const players = [...(Array.isArray(lineup) ? lineup : [])];
  for (const sub of Array.isArray(substitutions) ? substitutions : []) {
    if (sub?.teamSide !== side || !sub?.playerIn || !sub?.playerOut) continue;
    const outgoing = personKey(sub.playerOut);
    const index = players.findIndex((p) => personKey(p) === outgoing);
    if (index >= 0) {
      const prior = person(players[index]);
      const incoming = person(sub.playerIn);
      players[index] = { ...incoming, position: incoming.position || prior.position || null };
    }
  }
  return players.slice(0, 11);
};

export const TournamentPage: React.FC<TournamentPageProps> = ({ tournament, user, onBack, onCreateLeague, onJoinLeague, setCurrentTab, setActiveLeagueId }) => {
  const [tab, setTab] = useState<MainTab>('auctions');
  const [auctionSubTab, setAuctionSubTab] = useState<AuctionSubTab>('yours');
  const [fixtureBucket, setFixtureBucket] = useState<FixtureBucket>('live');
  const [userLeagues, setUserLeagues] = useState<DbLeague[]>([]);
  const [loading, setLoading] = useState(true);
  const [fixtures, setFixtures] = useState<Fixture[]>([]);
  const [teamNames, setTeamNames] = useState<Record<string, string>>({});
  const [fixturesLoading, setFixturesLoading] = useState(false);
  const [fantasyLeagueId, setFantasyLeagueId] = useState('');
  const [fantasyRows, setFantasyRows] = useState<FantasyRow[]>([]);
  const [fantasyLoading, setFantasyLoading] = useState(false);
  const [clockNow, setClockNow] = useState(Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setClockNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        let leagues: DbLeague[] = [];
        if (user?.id) {
          const [{ data: managedTeams, error: managedTeamsError }, { data: commissionedLeagues, error: commissionedError }] = await Promise.all([
            supabase.from('teams').select('league_id').eq('manager_id', user.id),
            supabase.from('leagues').select('*').eq('commissioner_id', user.id),
          ]);

          if (managedTeamsError) throw managedTeamsError;
          if (commissionedError) throw commissionedError;

          const managedLeagueIds = Array.from(new Set((managedTeams || []).map((team: any) => team.league_id).filter(Boolean)));
          let managedLeagues: DbLeague[] = [];
          if (managedLeagueIds.length) {
            const { data, error } = await supabase.from('leagues').select('*').in('id', managedLeagueIds);
            if (error) throw error;
            managedLeagues = (data || []) as DbLeague[];
          }

          const byId = new Map<string, DbLeague>();
          [...((commissionedLeagues || []) as DbLeague[]), ...managedLeagues].forEach((league) => byId.set(league.id, league));
          leagues = Array.from(byId.values()).sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
        }

        if (!cancelled) {
          setUserLeagues(leagues);
          const first = leagues.find((l) => l.football_competition_id === tournament.id);
          setFantasyLeagueId(first?.id || '');
        }
      } catch (error) {
        console.error('[TournamentPage] Failed to load user leagues:', error);
        if (!cancelled) {
          setUserLeagues([]);
          setFantasyLeagueId('');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [user?.id, tournament.id]);

  useEffect(() => {
    let cancelled = false;
    let firstLoad = true;
    const loadFixtures = async () => {
      if (firstLoad) setFixturesLoading(true);
      const { data, error } = await supabase
        .from('football_matches')
        .select('id,home_team_id,away_team_id,match_date,status,gameweek,round_label,home_score,away_score,match_minute,injury_time,venue,home_formation,away_formation,home_lineup,away_lineup,home_bench,away_bench,substitutions,live_data_last_synced_at')
        .eq('competition_id', tournament.id)
        .order('match_date', { ascending: true })
        .limit(100);
      if (!cancelled) {
        if (error) {
          console.error('[TournamentPage] Failed to load fixtures:', error);
          setFixtures([]);
        } else {
          const rows = (data || []) as Fixture[];
          setFixtures(rows);
          const ids = Array.from(new Set(rows.flatMap((r) => [r.home_team_id, r.away_team_id]).filter(Boolean)));
          if (ids.length) {
            const { data: teams } = await supabase.from('football_teams').select('id,name').in('id', ids);
            const map: Record<string, string> = {};
            (teams || []).forEach((t: any) => { map[t.id] = t.name; });
            if (!cancelled) setTeamNames(map);
          }
        }
        if (firstLoad) setFixturesLoading(false);
      }
      firstLoad = false;
    };
    loadFixtures();
    const poll = window.setInterval(loadFixtures, 60_000);
    return () => { cancelled = true; window.clearInterval(poll); };
  }, [tournament.id]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (!fantasyLeagueId) { setFantasyRows([]); return; }
      setFantasyLoading(true);
      const { data: points, error } = await supabase.from('football_fantasy_points').select('player_id,base_points').eq('league_id', fantasyLeagueId);
      if (error || !points) {
        if (!cancelled) { setFantasyRows([]); setFantasyLoading(false); }
        return;
      }
      const totals = new Map<string, number>();
      points.forEach((r: any) => totals.set(r.player_id, (totals.get(r.player_id) || 0) + Number(r.base_points || 0)));
      const ids = Array.from(totals.keys());
      if (!ids.length) {
        if (!cancelled) { setFantasyRows([]); setFantasyLoading(false); }
        return;
      }
      const { data: players } = await supabase.from('football_players').select('id,name,team_id').in('id', ids);
      const teamIds = Array.from(new Set((players || []).map((p: any) => p.team_id).filter(Boolean)));
      const { data: clubs } = teamIds.length ? await supabase.from('football_teams').select('id,name').in('id', teamIds) : { data: [] as any[] };
      const clubMap = new Map((clubs || []).map((c: any) => [c.id, c.name]));
      const rows = (players || []).map((p: any) => ({ player_id: p.id, name: p.name, club: clubMap.get(p.team_id) || 'Unknown Club', points: Math.round((totals.get(p.id) || 0) * 10) / 10 })).sort((a: any, b: any) => b.points - a.points);
      if (!cancelled) { setFantasyRows(rows); setFantasyLoading(false); }
    };
    load();
    return () => { cancelled = true; };
  }, [fantasyLeagueId]);

  const tournamentLeagues = useMemo(() => userLeagues.filter((l) => l.football_competition_id === tournament.id), [userLeagues, tournament.id]);
  const auctionLeagues = useMemo(() => tournamentLeagues.filter((l) => (l.mode || 'AUCTION') === 'AUCTION'), [tournamentLeagues]);
  const draftLeagues = useMemo(() => tournamentLeagues.filter((l) => l.mode === 'DRAFT'), [tournamentLeagues]);
  const activeAuctionLeagues = useMemo(() => auctionLeagues.filter((l) => ['LIVE_AUCTION', 'SEASON_ACTIVE'].includes(l.status)), [auctionLeagues]);

  const fixtureGroups = useMemo(() => {
    const live: Fixture[] = [];
    const upcoming: Fixture[] = [];
    const completed: Fixture[] = [];
    const threeHours = 3 * 60 * 60 * 1000;
    fixtures.forEach((fixture) => {
      const status = (fixture.status || '').trim().toUpperCase();
      const kickoff = new Date(fixture.match_date).getTime();
      const age = clockNow - kickoff;
      if (COMPLETED_STATUSES.includes(status)) { completed.push(fixture); return; }
      if (LIVE_STATUSES.includes(status)) { live.push(fixture); return; }
      if (NON_PLAYED_STATUSES.includes(status)) {
        if (kickoff > clockNow || status === 'POSTPONED' || status === 'SUSPENDED') upcoming.push(fixture); else completed.push(fixture);
        return;
      }
      if (kickoff > clockNow) upcoming.push(fixture);
      else if (age >= 0 && age <= threeHours) live.push(fixture);
      else completed.push(fixture);
    });
    return { live, upcoming, completed };
  }, [fixtures, clockNow]);

  const visibleFixtures = fixtureGroups[fixtureBucket];
  const openLeague = (league: DbLeague, destination: 'auction-league' | 'draft' = 'auction-league') => {
    setActiveLeagueId(league.id);
    setCurrentTab(destination === 'draft' ? 'draft' : 'auction-league');
  };
  const openFantasy = (league: DbLeague) => { setActiveLeagueId(league.id); setCurrentTab('fantasy'); };
  const actionsEnabled = tournament.status === 'LIVE' && tournament.isLaunchAvailable;

  return (
    <div className="space-y-8 pb-12">
      <button onClick={onBack} className="inline-flex min-h-[40px] items-center gap-2 text-xs font-bold text-[var(--text-secondary)] hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"><ArrowLeft className="h-4 w-4" /> Back to tournaments</button>
      <section className="overflow-hidden border border-[var(--border)] bg-[var(--primary-bg)]">
        <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[1fr_auto] lg:items-end lg:p-8">
          <div>
            <div className="flex flex-wrap items-center gap-2"><span className={`border px-2 py-1 text-[11px] font-bold normal-case tracking-normal ${statusClass[tournament.status]}`}>{tournament.status}</span><span className="text-[11px] font-bold normal-case tracking-normal text-[var(--text-muted)]">Football</span></div>
            <h1 className="mt-4 text-white av-page-title">{tournament.name}</h1>
            <div className="mt-3 flex items-center gap-2 text-xs text-[var(--text-secondary)]"><CalendarDays className="h-4 w-4 text-[var(--accent)]" />{tournament.seasonLabel || 'Current season'}</div>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex"><button onClick={onCreateLeague} disabled={!actionsEnabled} className="inline-flex min-h-[44px] items-center justify-center gap-2 border border-[var(--accent)] bg-[var(--accent)] px-4 text-[11px] normal-case disabled:opacity-35 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c] text-[#06253c] font-black hover:bg-[#36dcaa]"><Plus className="h-4 w-4" />Create League</button><button onClick={onJoinLeague} disabled={!actionsEnabled} className="inline-flex min-h-[44px] items-center justify-center gap-2 border border-[var(--border)] bg-[var(--secondary-surface)] px-4 text-[11px] font-bold normal-case text-white disabled:opacity-35 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"><LogIn className="h-4 w-4" />Join League</button></div>
        </div>
        {!actionsEnabled && <div className="border-t border-[var(--border)] px-5 py-3 text-[11px] font-bold normal-case text-[var(--text-muted)]">{tournament.status === 'UPCOMING' ? 'Create and Join unlock when this tournament goes live.' : 'This tournament is archived.'}</div>}
      </section>

      <div className="overflow-x-auto border border-[var(--border)] bg-[var(--main-surface)] scrollbar-none shadow-[0_18px_35px_rgba(0,0,0,.22)]"><div className="flex min-w-max">{([['auctions', 'Auctions', Gavel], ['drafts', 'Drafts', Users], ['fantasy', 'Fantasy Points', Trophy], ['rules', 'Rules', BookOpen]] as const).map(([id, label, Icon]) => <button key={id} onClick={() => setTab(id)} className={`flex min-h-[48px] items-center gap-2 border-b-2 px-4 text-[11px] font-bold normal-case ${tab === id ? 'border-[var(--accent)] text-white' : 'border-transparent text-[var(--text-muted)]'}`}><Icon className="h-4 w-4" />{label}</button>)}</div></div>

      {tab === 'auctions' && (
        <section className="space-y-5">
          <div className="flex items-center justify-between"><div><div className="text-[11px] font-bold normal-case text-[var(--accent)]">Auction mode</div><h2 className="mt-1 text-white av-card-title">Auction leagues</h2></div><Radio className="h-5 w-5 text-[var(--accent)]" /></div>
          <div className="grid grid-cols-2 gap-2 border border-[var(--border)] bg-[var(--main-surface)] p-1 shadow-[0_18px_35px_rgba(0,0,0,.22)]"><button onClick={() => setAuctionSubTab('yours')} className={`min-h-[40px] text-[11px] font-bold normal-case ${auctionSubTab === 'yours' ? 'bg-[var(--accent)] text-[#06253c]' : 'text-[var(--text-secondary)]'}`}>Your Auctions</button><button onClick={() => setAuctionSubTab('active')} className={`min-h-[40px] text-[11px] font-bold normal-case ${auctionSubTab === 'active' ? 'bg-[var(--accent)] text-[#06253c]' : 'text-[var(--text-secondary)]'}`}>In Progress</button></div>
          {loading ? <div className="h-36 animate-pulse border border-[var(--border)] bg-[var(--main-surface)] shadow-[0_18px_35px_rgba(0,0,0,.22)]" /> : <LeagueList leagues={auctionSubTab === 'yours' ? auctionLeagues : activeAuctionLeagues} emptyText={auctionSubTab === 'yours' ? 'You have not joined an auction league in this tournament yet.' : 'None of your auction leagues are currently in progress.'} onOpen={openLeague} />}
          <section className="overflow-hidden rounded-none border border-[#17305e] bg-[#071a3a]">
            <div className="flex flex-col gap-3 border-b border-[#17305e] p-4 sm:flex-row sm:items-center sm:justify-between"><div><div className="av-eyebrow">Match centre</div><h3 className="mt-1 text-white av-card-title">Fixtures & live matches</h3></div><div className="grid grid-cols-3 gap-1 rounded-none border border-[#17305e] bg-[#071a3a] p-1">{(['live', 'upcoming', 'completed'] as FixtureBucket[]).map((bucket) => <button key={bucket} onClick={() => setFixtureBucket(bucket)} className={`rounded-none px-3 py-2 text-[11px] font-bold normal-case tracking-normal ${fixtureBucket === bucket ? 'bg-[var(--accent)] text-[#06253c]' : 'text-[var(--text-muted)]'}`}>{bucket}</button>)}</div></div>
            {fixtureBucket === 'live' && <div className="border-b border-[#17305e] bg-[#061633] px-4 py-3 text-[11px] font-bold normal-case tracking-normal text-[var(--text-muted)]">Fantasy points remain <span className="text-white">0 / Pending</span> during live play and update after the stats sync completes.</div>}
            {fixturesLoading ? <div className="h-40 animate-pulse bg-[#141A21]" /> : visibleFixtures.length ? <div className="divide-y divide-white/10">{visibleFixtures.map((f) => <FixtureCard key={f.id} fixture={f} homeName={teamNames[f.home_team_id] || 'Home'} awayName={teamNames[f.away_team_id] || 'Away'} isLive={fixtureBucket === 'live'} isUpcoming={fixtureBucket === 'upcoming'} />)}</div> : <div className="p-7 text-sm text-[var(--text-muted)]">No {fixtureBucket} matches available right now.</div>}
          </section>
        </section>
      )}

      {tab === 'drafts' && <section className="space-y-4"><div><div className="text-[11px] font-bold normal-case text-[var(--accent)]">Draft mode</div><h2 className="mt-1 text-white av-card-title">Your draft leagues</h2><p className="mt-1 text-[var(--text-muted)] text-[13px] leading-6">Draft leagues use the same fantasy records and match breakdown system after squads are selected.</p></div><DraftLeagueList leagues={draftLeagues} emptyText="You have not joined a draft league in this tournament yet." onDraft={(l) => openLeague(l, 'draft')} onFantasy={openFantasy} /></section>}
      {tab === 'fantasy' && <section className="space-y-4"><div><div className="text-[11px] font-bold normal-case text-[var(--accent)]">Real scoring data</div><h2 className="mt-1 text-white av-card-title">Fantasy Points</h2><p className="mt-1 text-[var(--text-muted)] text-[13px] leading-6">Fantasy scoring is league-specific because commissioners can choose different rules. Select one of your leagues below.</p></div>{tournamentLeagues.length ? <><select value={fantasyLeagueId} onChange={(e) => setFantasyLeagueId(e.target.value)} className="min-h-[44px] w-full max-w-md border border-[var(--border)] bg-[var(--main-surface)] px-3 text-sm font-bold text-white focus:border-[#29d39c] shadow-[0_18px_35px_rgba(0,0,0,.22)]">{tournamentLeagues.map((l) => <option key={l.id} value={l.id}>{l.name} · {l.football_scoring_ruleset === 'CLASSIC_FPL' ? 'Classic FPL' : 'AuctionVerse Custom'}</option>)}</select>{fantasyLoading ? <div className="h-40 animate-pulse border border-[var(--border)] bg-[var(--main-surface)] shadow-[0_18px_35px_rgba(0,0,0,.22)]" /> : fantasyRows.length ? <div className="divide-y divide-[var(--border)] border border-[var(--border)] bg-[var(--main-surface)] shadow-[0_18px_35px_rgba(0,0,0,.22)]">{fantasyRows.slice(0, 100).map((r, i) => <div key={r.player_id} className="grid grid-cols-[36px_1fr_auto] items-center gap-3 px-4 py-3"><span className="text-xs font-bold text-[var(--text-muted)]">#{i + 1}</span><div><div className="text-sm font-bold text-white">{r.name}</div><div className="text-[11px] text-[var(--text-muted)]">{r.club}</div></div><span className="text-sm font-bold text-[var(--accent)]">{r.points} pts</span></div>)}</div> : <div className="border border-[var(--border)] bg-[var(--main-surface)] p-6 text-sm text-[var(--text-muted)] shadow-[0_18px_35px_rgba(0,0,0,.22)]">No fantasy points have been generated for this league yet.</div>}</> : <div className="border border-[var(--border)] bg-[var(--main-surface)] p-6 text-sm text-[var(--text-muted)] shadow-[0_18px_35px_rgba(0,0,0,.22)]">Join or create a league in this tournament to view its fantasy points.</div>}</section>}
      {tab === 'rules' && <section className="grid gap-3 lg:grid-cols-2"><Rule title="Auction rules" text="Live or manual auction, configurable player pool, squad size, budget, scoring roster, waivers, trades and C/VC policy." /><Rule title="Draft rules" text="Snake-draft squad building with league-specific scoring and roster settings." /></section>}
    </div>
  );
};

const FixtureCard = ({ fixture, homeName, awayName, isLive, isUpcoming }: { fixture: Fixture; homeName: string; awayName: string; isLive: boolean; isUpcoming: boolean }) => {
  const hasScore = !isUpcoming && fixture.home_score !== null && fixture.away_score !== null;
  const hasLineups = (fixture.home_lineup?.length || 0) > 0 || (fixture.away_lineup?.length || 0) > 0;
  const kickoffTimeIst = formatIstKickoffTime(fixture.match_date);
  const kickoffDateIst = formatIstKickoffDate(fixture.match_date);
  return <article className="p-4 sm:p-5"><div className="grid gap-4 sm:grid-cols-[110px_1fr_auto] sm:items-center"><div className="text-[11px] font-bold normal-case tracking-normal text-[var(--text-muted)]">{fixture.gameweek ? `GW ${fixture.gameweek}` : fixture.round_label || 'Fixture'}</div><div><div className="flex flex-wrap items-center gap-3 text-sm font-bold text-white"><span className="min-w-0 truncate">{homeName}</span><span className={isUpcoming ? 'rounded-none border border-[#17305e] bg-[#071a3a] px-2.5 py-1 [font-family:var(--font-body)] tabular-nums text-xs text-[#d9e4ff]' : hasScore ? 'text-xl text-white' : 'text-[var(--text-muted)]'}>{isUpcoming ? kickoffTimeIst : hasScore ? `${fixture.home_score} – ${fixture.away_score}` : 'vs'}</span><span className="min-w-0 truncate">{awayName}</span></div>{isLive && <div className="mt-2 inline-flex items-center gap-2 rounded-full border border-red-500/25 bg-red-500/10 px-2.5 py-1 text-[11px] font-bold normal-case tracking-normal text-red-300"><span className="h-1.5 w-1.5 rounded-full bg-red-400" />{matchMinuteLabel(fixture)} · Fantasy 0 / Pending</div>}{fixture.venue && <div className="mt-2 text-[11px] text-[var(--text-muted)]">{fixture.venue}</div>}</div><div className="text-left text-[11px] text-[var(--text-muted)] sm:text-right"><div>{kickoffDateIst}{!isUpcoming ? ` · ${kickoffTimeIst}` : ''}</div><div className="mt-1 font-bold normal-case text-[var(--accent)]">{fixture.status || 'Scheduled'}</div></div></div>{isLive && <div className="mt-4 border-t border-[#17305e] pt-4">{hasLineups ? <div className="grid gap-4 lg:grid-cols-2"><LiveFormation teamName={homeName} formation={fixture.home_formation} lineup={currentOnField(fixture.home_lineup, fixture.substitutions, 'home')} substitutions={(fixture.substitutions || []).filter((s) => s.teamSide === 'home')} /><LiveFormation teamName={awayName} formation={fixture.away_formation} lineup={currentOnField(fixture.away_lineup, fixture.substitutions, 'away')} substitutions={(fixture.substitutions || []).filter((s) => s.teamSide === 'away')} /></div> : <div className="rounded-none border border-[#17305e] bg-[#071a3a] p-4 text-xs text-[var(--text-muted)]">Lineups and formation will appear here when the live-data provider publishes them.</div>}</div>}</article>;
};

const LiveFormation = ({ teamName, formation, lineup, substitutions }: { teamName: string; formation: string | null; lineup: LivePerson[]; substitutions: LiveSubstitution[] }) => {
  const rows = formationRows(formation, lineup.length);
  let cursor = 0;
  return <div className="overflow-hidden rounded-none border border-[#17305e] bg-[#0E151B]"><div className="flex items-center justify-between border-b border-[#17305e] px-4 py-3"><div className="min-w-0"><div className="truncate text-xs font-bold text-white">{teamName}</div><div className="mt-0.5 text-[11px] font-bold normal-case tracking-normal text-[var(--text-muted)]">Current XI</div></div><span className="rounded-none border border-[#29d39c]/25 bg-[#29d39c]/10 px-2 py-1 [font-family:var(--font-body)] tabular-nums text-[11px] font-bold text-[#d9e4ff]">{formation || 'Formation'}</span></div><div className="relative min-h-[310px] overflow-hidden bg-[linear-gradient(180deg,#123D2D_0%,#0F3327_100%)] p-4"><div className="pointer-events-none absolute inset-3 rounded-none border border-white/20" /><div className="pointer-events-none absolute left-1/2 top-3 bottom-3 border-l border-white/20" /><div className="pointer-events-none absolute left-1/2 top-1/2 h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/20" /><div className="relative z-10 flex min-h-[278px] flex-col justify-around gap-3">{rows.map((count, rowIndex) => { const row = lineup.slice(cursor, cursor + count); cursor += count; return <div key={`${rowIndex}-${count}`} className="flex items-center justify-around gap-1">{row.map((playerValue, index) => { const p = person(playerValue); return <div key={`${personKey(playerValue)}-${index}`} className="w-[72px] text-center"><div className="mx-auto grid h-8 w-8 place-items-center rounded-full border border-[#17305e] bg-[#071B14]/90 text-[11px] font-bold text-white shadow-lg">{p.shirtNumber ?? '•'}</div><div className="mt-1 truncate rounded-none bg-black/45 px-1 py-0.5 text-[11px] font-bold text-white">{p.name || 'Player'}</div><div className="mt-0.5 [font-family:var(--font-body)] tabular-nums text-[11px] font-bold text-[#B9E6D2]">0</div></div>; })}</div>; })}</div></div><div className="border-t border-[#17305e] px-4 py-3"><div className="mb-2 text-[11px] font-bold normal-case tracking-normal text-[var(--text-muted)]">Substitutions</div>{substitutions.length ? <div className="space-y-2">{substitutions.map((sub, index) => <div key={`${sub.minute ?? 'sub'}-${index}`} className="grid grid-cols-[38px_1fr] gap-2 text-[11px]"><span className="[font-family:var(--font-body)] tabular-nums font-bold text-[#d9e4ff]">{sub.minute ? `${sub.minute}${sub.injuryTime ? `+${sub.injuryTime}` : ''}'` : '—'}</span><div className="min-w-0"><div className="truncate text-emerald-300">↑ {personName(sub.playerIn)}</div><div className="truncate text-red-300">↓ {personName(sub.playerOut)}</div></div></div>)}</div> : <div className="text-[11px] text-[var(--text-muted)]">No substitutions recorded yet.</div>}</div></div>;
};

const LeagueList = ({ leagues, emptyText, onOpen }: { leagues: DbLeague[]; emptyText: string; onOpen: (league: DbLeague) => void }) => !leagues.length ? <div className="border border-[var(--border)] bg-[var(--main-surface)] p-7 text-sm text-[var(--text-muted)] shadow-[0_18px_35px_rgba(0,0,0,.22)]">{emptyText}</div> : <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{leagues.map((l) => <button key={l.id} onClick={() => onOpen(l)} className="border border-[var(--border)] bg-[var(--main-surface)] p-5 text-left hover:border-[var(--accent)]/50 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c] shadow-[0_18px_35px_rgba(0,0,0,.22)]"><div className="text-lg font-bold text-white">{l.name}</div><div className="mt-1 text-[11px] font-bold normal-case text-[var(--text-muted)]">{(l.status || 'UPCOMING').replaceAll('_', ' ')}</div></button>)}</div>;

const DraftLeagueList = ({ leagues, emptyText, onDraft, onFantasy }: { leagues: DbLeague[]; emptyText: string; onDraft: (league: DbLeague) => void; onFantasy: (league: DbLeague) => void }) => !leagues.length ? <div className="border border-[var(--border)] bg-[var(--main-surface)] p-7 text-sm text-[var(--text-muted)] shadow-[0_18px_35px_rgba(0,0,0,.22)]">{emptyText}</div> : <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{leagues.map((l) => <div key={l.id} className="border border-[var(--border)] bg-[var(--main-surface)] p-5 shadow-[0_18px_35px_rgba(0,0,0,.22)]"><div className="text-lg font-bold text-white">{l.name}</div><div className="mt-1 text-[11px] font-bold normal-case text-[var(--text-muted)]">{(l.status || 'UPCOMING').replaceAll('_', ' ')}</div><div className="mt-4 grid grid-cols-2 gap-2"><button onClick={() => onDraft(l)} className="min-h-[38px] border border-[var(--accent)] bg-[var(--accent)] px-3 text-[11px] normal-case transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c] text-[#06253c] font-black hover:bg-[#36dcaa]">Open Draft</button><button onClick={() => onFantasy(l)} className="min-h-[38px] border border-[var(--border)] px-3 text-[11px] font-bold normal-case text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">Fantasy</button></div></div>)}</div>;

const Rule = ({ title, text }: { title: string; text: string }) => <div className="border border-[var(--border)] bg-[var(--main-surface)] p-5 shadow-[0_18px_35px_rgba(0,0,0,.22)]"><div className="text-sm font-bold text-white">{title}</div><p className="mt-2 text-[var(--text-muted)] text-[13px] leading-6">{text}</p></div>;
