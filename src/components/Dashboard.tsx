import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import { Archive, ArrowRight, CalendarClock, Clock3, Compass, Radio, Trophy, Users } from 'lucide-react';
import { League, Player, Team } from '../types';
import { Profile, supabase } from '../lib/supabase';
import { DbLeague } from '../lib/db';
import { TournamentSelection } from './TournamentPage';

interface DashboardProps {
  activeLeague: League | null;
  teams: Team[];
  myTeam: Team | null;
  players: Player[];
  setCurrentTab: (tab: string) => void;
  onOpenCreateLeague: () => void;
  onOpenJoinLeague: (code?: string) => void;
  user: SupabaseUser | null;
  profile: Profile | null;
  setActiveLeagueId: (id: string) => void;
  onOpenTournament: (tournament: TournamentSelection) => void;
}

type TournamentStatus = 'LIVE' | 'UPCOMING' | 'COMPLETED';

type DashboardTournament = {
  id: string;
  name: string;
  season_label: string | null;
  dashboard_status: TournamentStatus;
  is_launch_available: boolean;
};

type DashboardLeague = DbLeague & {
  joined_teams_count?: number;
  user_team_name?: string;
};

const PREMIER_LEAGUE_IMAGE = 'https://images.unsplash.com/photo-1610201417828-29dd1173d62f?auto=format&fit=crop&fm=jpg&q=80&w=1600';
const LA_LIGA_IMAGE = 'https://images.pexels.com/photos/270085/pexels-photo-270085.jpeg?auto=compress&cs=tinysrgb&w=1200';
const UCL_IMAGE = '/ucl-stadium.svg';

const getTournamentImage = (name: string) => {
  const normalized = name.trim().toLowerCase();
  if (normalized.includes('premier league')) return PREMIER_LEAGUE_IMAGE;
  if (normalized.includes('la liga') || normalized.includes('laliga')) return LA_LIGA_IMAGE;
  if (normalized.includes('champions league') || normalized === 'ucl' || normalized.includes('uefa champions')) return UCL_IMAGE;
  return null;
};

const isPremierLeagueTournament = (name: string) => name.trim().toLowerCase().includes('premier league');
const isLaLigaTournament = (name: string) => {
  const normalized = name.trim().toLowerCase();
  return normalized.includes('la liga') || normalized.includes('laliga');
};
const isUclTournament = (name: string) => {
  const normalized = name.trim().toLowerCase();
  return normalized.includes('champions league') || normalized === 'ucl' || normalized.includes('uefa champions');
};

const SectionHeading = ({ eyebrow, title, description, icon: Icon }: { eyebrow: string; title: string; description: string; icon: React.ElementType }) => (
  <div className="mb-6">
    <div className="mb-3 av-eyebrow"><Icon className="h-3.5 w-3.5" />{eyebrow}</div>
    <h2 className="text-[var(--text-primary)] av-card-title">{title}</h2>
    <p className="mt-1.5 max-w-2xl text-[var(--text-secondary)] text-[13px] leading-6">{description}</p>
  </div>
);

const UclStarRing = () => {
  const stars = [
    [80, 50], [71.2, 71.2], [50, 80], [28.8, 71.2],
    [20, 50], [28.8, 28.8], [50, 20], [71.2, 28.8],
  ];

  return (
    <svg viewBox="0 0 100 100" className="h-9 w-9" aria-hidden="true">
      <g fill="currentColor">
        {stars.map(([x, y], index) => (
          <path
            key={index}
            d="M0,-8.5 L1.9,-1.9 L8.5,0 L1.9,1.9 L0,8.5 L-1.9,1.9 L-8.5,0 L-1.9,-1.9 Z"
            transform={`translate(${x},${y})`}
          />
        ))}
      </g>
    </svg>
  );
};

const EnglandFlag = () => (
  <svg viewBox="0 0 60 40" className="h-8 w-10 overflow-hidden rounded-[4px] shadow-sm" aria-hidden="true">
    <rect width="60" height="40" fill="#fff" />
    <rect x="25" width="10" height="40" fill="#CE1124" />
    <rect y="15" width="60" height="10" fill="#CE1124" />
  </svg>
);

const SpainFlag = () => (
  <svg viewBox="0 0 60 40" className="h-8 w-10 overflow-hidden rounded-[4px] shadow-sm" aria-hidden="true">
    <rect width="60" height="40" fill="#AA151B" />
    <rect y="10" width="60" height="20" fill="#F1BF00" />
  </svg>
);

const TournamentMark = ({ name }: { name: string }) => {
  if (isPremierLeagueTournament(name)) {
    return (
      <div className="grid h-14 w-14 shrink-0 place-items-center rounded-none border border-[#17305e] bg-[#071a3a]/90 shadow-[0_0_24px_rgba(206,17,36,0.2)] backdrop-blur-sm">
        <EnglandFlag />
      </div>
    );
  }

  if (isLaLigaTournament(name)) {
    return (
      <div className="grid h-14 w-14 shrink-0 place-items-center rounded-none border border-[#17305e] bg-[#071a3a]/90 shadow-[0_0_24px_rgba(241,191,0,0.18)] backdrop-blur-sm">
        <SpainFlag />
      </div>
    );
  }

  if (isUclTournament(name)) {
    return (
      <div className="grid h-14 w-14 shrink-0 place-items-center rounded-none border border-[#17305e] bg-[#071a3a]/90 text-white shadow-[0_0_24px_rgba(5,108,237,0.22)] backdrop-blur-sm">
        <UclStarRing />
      </div>
    );
  }

  const initials = name.split(/\s+/).filter(Boolean).slice(0, 3).map((word) => word[0]).join('').toUpperCase();
  return <div className="grid h-12 w-12 shrink-0 place-items-center rounded-none border border-[#17305e] bg-[#0a1f45] [font-family:var(--font-body)] tabular-nums text-sm font-bold tracking-normal text-[var(--text-primary)]">{initials || 'AV'}</div>;
};

export const Dashboard: React.FC<DashboardProps> = ({ user, onOpenTournament, setActiveLeagueId, setCurrentTab, onOpenCreateLeague, onOpenJoinLeague }) => {
  const [tournaments, setTournaments] = useState<DashboardTournament[]>([]);
  const [userLeagues, setUserLeagues] = useState<DashboardLeague[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const loadDashboardData = useCallback(async () => {
    setIsLoading(true);
    try {
      const tournamentPromise = supabase
        .from('football_competitions')
        .select('id, name, season_label, dashboard_status, dashboard_visible, is_launch_available')
        .eq('dashboard_visible', true)
        .order('name', { ascending: true });

      let leagues: DashboardLeague[] = [];
      if (user?.id) {
        // Do not build a PostgREST OR string here. Two explicit ownership queries are
        // more reliable and guarantee that both commissioners and joined managers
        // see their leagues now and for future team creations.
        const [{ data: ownedTeams, error: ownedTeamsError }, { data: commissioned, error: commissionedError }] = await Promise.all([
          supabase.from('teams').select('league_id,team_name').eq('manager_id', user.id),
          supabase.from('leagues').select('*').eq('commissioner_id', user.id),
        ]);
        if (ownedTeamsError) throw ownedTeamsError;
        if (commissionedError) throw commissionedError;

        const teamNameMap = new Map<string, string>();
        (ownedTeams || []).forEach((team: any) => teamNameMap.set(team.league_id, team.team_name));
        const joinedLeagueIds = Array.from(new Set((ownedTeams || []).map((team: any) => team.league_id).filter(Boolean)));

        let joinedLeagues: any[] = [];
        if (joinedLeagueIds.length) {
          const { data, error } = await supabase.from('leagues').select('*').in('id', joinedLeagueIds);
          if (error) throw error;
          joinedLeagues = data || [];
        }

        const byId = new Map<string, any>();
        [...(commissioned || []), ...joinedLeagues].forEach((league: any) => byId.set(league.id, league));
        const leagueIds = Array.from(byId.keys());
        const counts = new Map<string, number>();

        if (leagueIds.length) {
          const { data: allTeams, error: countError } = await supabase.from('teams').select('league_id').in('league_id', leagueIds);
          if (countError) throw countError;
          (allTeams || []).forEach((team: any) => counts.set(team.league_id, (counts.get(team.league_id) || 0) + 1));
        }

        leagues = Array.from(byId.values())
          .map((league: any) => ({
            ...league,
            joined_teams_count: counts.get(league.id) || 0,
            user_team_name: teamNameMap.get(league.id),
          }))
          .sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      }

      const { data, error } = await tournamentPromise;
      if (error) throw error;
      setTournaments((data || []) as DashboardTournament[]);
      setUserLeagues(leagues);
    } catch (error) {
      console.error('[Dashboard] Failed to load tournament dashboard:', error);
      setTournaments([]);
      setUserLeagues([]);
    } finally {
      setIsLoading(false);
    }
  }, [user?.id]);

  useEffect(() => { loadDashboardData(); }, [loadDashboardData]);

  const liveTournaments = useMemo(() => tournaments.filter((t) => t.dashboard_status === 'LIVE'), [tournaments]);
  const upcomingTournaments = useMemo(() => tournaments.filter((t) => t.dashboard_status === 'UPCOMING'), [tournaments]);
  const completedTournaments = useMemo(() => tournaments.filter((t) => t.dashboard_status === 'COMPLETED'), [tournaments]);
  const joinedLiveTournaments = useMemo(() => liveTournaments.filter((t) => userLeagues.some((league) => league.football_competition_id === t.id)), [liveTournaments, userLeagues]);

  const openTournament = (tournament: DashboardTournament) => onOpenTournament({
    id: tournament.id,
    name: tournament.name,
    seasonLabel: tournament.season_label,
    status: tournament.dashboard_status,
    isLaunchAvailable: tournament.is_launch_available,
  });

  const openLeague = (league: DashboardLeague) => {
    setActiveLeagueId(league.id);
    setCurrentTab(league.status === 'UPCOMING' ? 'lobby' : 'auction-league');
  };

  if (isLoading) {
    return <div className="space-y-6 animate-pulse"><div className="h-44 rounded-none border border-[#17305e] bg-[#071a3a]" /><div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">{[1,2,3].map((i)=><div key={i} className="h-48 rounded-none border border-[#17305e] bg-[#071a3a]" />)}</div></div>;
  }

  const renderCard = (tournament: DashboardTournament, statusLabel: string, Icon: React.ElementType, muted = false) => {
    const image = getTournamentImage(tournament.name);
    return (
      <button
        key={tournament.id}
        onClick={() => openTournament(tournament)}
        className={`group relative flex min-h-[210px] w-full flex-col justify-between overflow-hidden rounded-none border border-[#17305e] bg-[#071a3a] p-5 text-left transition-colors duration-200 hover:border-[#29d39c]/50 ${muted ? 'opacity-75' : ''}`}
      >
        {image && <img src={image} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />}
        {image && <div className="absolute inset-0 bg-gradient-to-t from-[#03122f] via-[#061633]/80 to-[#061633]/35" />}
        <div className="relative z-10 flex items-start justify-between gap-4">
          <TournamentMark name={tournament.name} />
          <span className="inline-flex items-center gap-1.5 rounded-none border border-[#17305e] bg-[#071a3a]/85 px-2 py-1 [font-family:var(--font-body)] tabular-nums text-[11px] font-semibold normal-case tracking-normal text-[var(--text-secondary)] backdrop-blur-sm"><Icon className="h-3 w-3 text-[#29d39c]" />{statusLabel}</span>
        </div>
        <div className="relative z-10 mt-8">
          <h3 className="text-white drop-shadow-sm av-card-title">{tournament.name}</h3>
          <div className="mt-2 flex items-center justify-between gap-3">
            <span className="[font-family:var(--font-body)] tabular-nums text-[11px] font-medium normal-case tracking-normal text-[#a8b4ca]">Football · {tournament.season_label || 'Current season'}</span>
            <ArrowRight className="h-4 w-4 text-[#d9e4ff] transition-transform group-hover:translate-x-0.5" />
          </div>
        </div>
      </button>
    );
  };

  const EmptyState = ({ children }: { children: React.ReactNode }) => (
    <div className="rounded-none border border-[#17305e] bg-[#071a3a] p-8 text-sm text-[var(--text-muted)]">{children}</div>
  );

  return (
    <div className="space-y-12 pb-8">
      <section className="relative isolate overflow-hidden rounded-2xl border border-[#25466a] bg-[radial-gradient(ellipse_at_top_right,#174452,#0a1b36_59%)] p-5 text-white sm:p-8">
        <div className="av-eyebrow"><Trophy className="h-3.5 w-3.5" /> AuctionVerse</div>
        <h1 className="mt-3 font-['Outfit'] text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">Get your squad together.</h1>
        <p className="mt-2 max-w-xl text-base leading-6 text-[#c5d8ec]">Host the league or join the one your friends already started.</p>
        {user && <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <button type="button" onClick={onOpenCreateLeague} className="group flex min-h-[72px] items-center justify-between gap-3 rounded-xl bg-[#a1f3b9] px-4 py-3 text-left text-[#102a23] transition hover:bg-[#bcffd0] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
            <span><span className="block text-lg font-extrabold">Start a league</span><span className="block text-sm font-medium">Pick your sport and invite friends.</span></span><Trophy className="h-6 w-6 shrink-0" aria-hidden="true" />
          </button>
          <button type="button" onClick={() => onOpenJoinLeague()} className="group flex min-h-[72px] items-center justify-between gap-3 rounded-xl border border-[#6c93af] bg-[#101f3a] px-4 py-3 text-left transition hover:bg-[#193356] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
            <span><span className="block text-lg font-extrabold">Join with a code</span><span className="block text-sm font-medium text-[#c5d8ec]">Use the invite your friend shared.</span></span><Users className="h-6 w-6 shrink-0" aria-hidden="true" />
          </button>
        </div>}
      </section>

      {user && <section>
        <SectionHeading eyebrow="Your leagues" title="Your AuctionVerse Leagues" description="Every league you created or joined with a manager team appears here automatically." icon={Users} />
        {userLeagues.length ? <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">{userLeagues.map((league) => (
          <button key={league.id} onClick={() => openLeague(league)} className="group av-panel p-5 text-left transition hover:border-[#29d39c]/50 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="truncate av-card-title text-[#2de1aa]">{league.name}</div>
                <div className="mt-1 [font-family:var(--font-body)] tabular-nums text-[11px] normal-case tracking-normal text-[#d9e4ff]">{league.sport.replace('_', ' ')} · {league.mode}</div>
              </div>
              <span className="shrink-0 rounded-none border border-[#17305e] bg-[#061633] px-2 py-1 [font-family:var(--font-body)] tabular-nums text-[11px] font-semibold normal-case text-[var(--text-secondary)]">{league.status.replace('_', ' ')}</span>
            </div>
            <div className="mt-5 space-y-1 text-xs text-[var(--text-secondary)]">
              <div>{league.user_team_name ? `Your team: ${league.user_team_name}` : league.commissioner_id === user.id ? 'You are the commissioner' : 'Joined manager'}</div>
              <div>{league.joined_teams_count || 0}/{league.max_teams} teams joined</div>
            </div>
            <div className="mt-4 flex items-center justify-end gap-1 text-xs font-bold text-[#d9e4ff]">Open league <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" /></div>
          </button>
        ))}</div> : <EmptyState>You have not created or joined a league yet.</EmptyState>}
      </section>}

      {joinedLiveTournaments.length > 0 && <section><SectionHeading eyebrow="Your competitions" title="Your Live Tournaments" description="Live tournaments where you already have a joined AuctionVerse league." icon={Radio} /><div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">{joinedLiveTournaments.map((t) => renderCard(t, 'Joined', Radio))}</div></section>}

      <section>
        <SectionHeading eyebrow="Live now" title="Live Competitions" description="Open a tournament to create or join a league and choose a mode." icon={Compass} />
        {liveTournaments.length ? <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">{liveTournaments.map((t) => renderCard(t, 'Live now', Radio))}</div> : <EmptyState>No tournaments are live right now.</EmptyState>}
      </section>

      <section>
        <SectionHeading eyebrow="Next up" title="Upcoming Tournaments" description="Upcoming tournaments can be opened for information, but Create and Join stay disabled until launch." icon={CalendarClock} />
        {upcomingTournaments.length ? <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">{upcomingTournaments.map((t) => renderCard(t, 'Upcoming', Clock3, true))}</div> : <EmptyState>No upcoming tournaments announced yet.</EmptyState>}
      </section>

      <section>
        <SectionHeading eyebrow="Archive" title="Completed Tournaments" description="Finished real-world tournaments only. Completed user leagues do not create tournament cards." icon={Archive} />
        {completedTournaments.length ? <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">{completedTournaments.map((t) => renderCard(t, 'Completed', Archive))}</div> : <EmptyState>No completed tournaments in the archive yet.</EmptyState>}
      </section>
    </div>
  );
};