import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import { Archive, ArrowRight, CalendarClock, Clock3, Compass, Radio, Trophy } from 'lucide-react';
import { League, Player, Team } from '../types';
import { Profile, supabase } from '../lib/supabase';
import { DbLeague, fetchUserLeaguesFromDb } from '../lib/db';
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

const SectionHeading = ({ eyebrow, title, description, icon: Icon }: { eyebrow: string; title: string; description: string; icon: React.ElementType }) => (
  <div className="mb-4">
    <div className="mb-1.5 flex items-center gap-2 text-[9px] font-black uppercase tracking-[0.18em] text-[var(--accent)]"><Icon className="h-3.5 w-3.5" />{eyebrow}</div>
    <h2 className="text-xl font-black tracking-[-0.025em] text-white sm:text-2xl">{title}</h2>
    <p className="mt-1 max-w-2xl text-xs leading-5 text-[var(--text-secondary)]">{description}</p>
  </div>
);

const TournamentMark = ({ name }: { name: string }) => {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 3).map((word) => word[0]).join('').toUpperCase();
  return <div className="grid h-12 w-12 shrink-0 place-items-center border border-[var(--border)] bg-[#0b0e11] text-sm font-black tracking-[0.08em] text-white">{initials || 'AV'}</div>;
};

export const Dashboard: React.FC<DashboardProps> = ({ user, onOpenTournament }) => {
  const [tournaments, setTournaments] = useState<DashboardTournament[]>([]);
  const [userLeagues, setUserLeagues] = useState<DbLeague[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const loadDashboardData = useCallback(async () => {
    setIsLoading(true);
    try {
      const tournamentPromise = supabase
        .from('football_competitions')
        .select('id, name, season_label, dashboard_status, dashboard_visible, is_launch_available')
        .eq('dashboard_visible', true)
        .order('name', { ascending: true });
      const leaguePromise = user?.id ? fetchUserLeaguesFromDb(user.id) : Promise.resolve([] as DbLeague[]);
      const [{ data, error }, leagues] = await Promise.all([tournamentPromise, leaguePromise]);
      if (error) throw error;
      setTournaments((data || []) as DashboardTournament[]);
      setUserLeagues(leagues || []);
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

  if (isLoading) {
    return <div className="space-y-5 animate-pulse"><div className="h-40 border border-[var(--border)] bg-[var(--main-surface)]" /><div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{[1,2,3].map((i)=><div key={i} className="h-48 border border-[var(--border)] bg-[var(--main-surface)]" />)}</div></div>;
  }

  const renderCard = (tournament: DashboardTournament, statusLabel: string, Icon: React.ElementType, muted = false) => (
    <button
      key={tournament.id}
      onClick={() => openTournament(tournament)}
      className={`group flex min-h-[184px] w-full flex-col justify-between border border-[var(--border)] bg-[var(--main-surface)] p-5 text-left transition hover:border-[var(--accent)]/55 hover:bg-[var(--secondary-surface)] ${muted ? 'opacity-80' : ''}`}
    >
      <div className="flex items-start justify-between gap-4">
        <TournamentMark name={tournament.name} />
        <span className="inline-flex items-center gap-1.5 border border-[var(--border)] bg-[var(--secondary-surface)] px-2 py-1 text-[8px] font-black uppercase tracking-[0.12em] text-[var(--text-muted)]"><Icon className="h-3 w-3" />{statusLabel}</span>
      </div>
      <div className="mt-5">
        <h3 className="text-lg font-black tracking-[-0.02em] text-white">{tournament.name}</h3>
        <div className="mt-1 flex items-center justify-between gap-3">
          <span className="text-[10px] font-bold uppercase tracking-[0.11em] text-[var(--text-muted)]">Football · {tournament.season_label || 'Current season'}</span>
          <ArrowRight className="h-4 w-4 text-[var(--accent)] transition-transform group-hover:translate-x-0.5" />
        </div>
      </div>
    </button>
  );

  return (
    <div className="space-y-9 pb-10">
      <section className="relative overflow-hidden border border-[var(--border)] bg-[var(--primary-bg)] px-5 py-7 sm:px-7 sm:py-9 lg:px-9">
        <div className="absolute inset-y-0 left-0 w-1 bg-[var(--accent)]" />
        <div className="max-w-3xl">
          <div className="flex items-center gap-2 text-[9px] font-black uppercase tracking-[0.2em] text-[var(--accent)]"><Trophy className="h-3.5 w-3.5" /> Tournament Hub</div>
          <h1 className="mt-3 text-3xl font-black tracking-[-0.04em] text-white sm:text-5xl">Find your next competition.</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--text-secondary)]">Choose a tournament first. Create, join, rules, auctions, drafts, fantasy points and fixtures now live inside the tournament page instead of cluttering the dashboard.</p>
        </div>
      </section>

      {joinedLiveTournaments.length > 0 && <section><SectionHeading eyebrow="Your competitions" title="Your Live Tournaments" description="Live tournaments where you already have a joined AuctionVerse league." icon={Radio} /><div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{joinedLiveTournaments.map((t) => renderCard(t, 'Joined', Radio))}</div></section>}

      <section>
        <SectionHeading eyebrow="Live now" title="Live Competitions" description="Open a tournament to create or join a league and choose a mode." icon={Compass} />
        {liveTournaments.length ? <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{liveTournaments.map((t) => renderCard(t, 'Live now', Radio))}</div> : <div className="border border-[var(--border)] bg-[var(--main-surface)] p-8 text-sm text-[var(--text-muted)]">No tournaments are live right now.</div>}
      </section>

      <section>
        <SectionHeading eyebrow="Next up" title="Upcoming Tournaments" description="Upcoming tournaments can be opened for information, but Create and Join stay disabled until launch." icon={CalendarClock} />
        {upcomingTournaments.length ? <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{upcomingTournaments.map((t) => renderCard(t, 'Upcoming', Clock3, true))}</div> : <div className="border border-[var(--border)] bg-[var(--main-surface)] p-8 text-sm text-[var(--text-muted)]">No upcoming tournaments announced yet.</div>}
      </section>

      <section>
        <SectionHeading eyebrow="Archive" title="Completed Tournaments" description="Finished real-world tournaments only. Completed user leagues do not create tournament cards." icon={Archive} />
        {completedTournaments.length ? <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{completedTournaments.map((t) => renderCard(t, 'Completed', Archive, true))}</div> : <div className="border border-[var(--border)] bg-[var(--main-surface)] p-8 text-sm text-[var(--text-muted)]">No completed tournaments in the archive yet.</div>}
      </section>
    </div>
  );
};
