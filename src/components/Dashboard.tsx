import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import {
  Archive,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock3,
  Compass,
  LogIn,
  Plus,
  Radio,
  Trophy,
} from 'lucide-react';
import { League, Player, Team } from '../types';
import { Profile, supabase } from '../lib/supabase';
import { DbLeague, fetchUserLeaguesFromDb } from '../lib/db';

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
}

type TournamentStatus = 'LIVE' | 'UPCOMING' | 'COMPLETED';

type DashboardTournament = {
  id: string;
  name: string;
  season_label: string | null;
  dashboard_status: TournamentStatus;
  is_launch_available: boolean;
};

const SectionHeading = ({
  eyebrow,
  title,
  description,
  icon: Icon,
}: {
  eyebrow: string;
  title: string;
  description: string;
  icon: React.ElementType;
}) => (
  <div className="mb-4 flex items-start justify-between gap-4">
    <div>
      <div className="mb-1.5 flex items-center gap-2 text-[9px] font-black uppercase tracking-[0.18em] text-[var(--accent)]">
        <Icon className="h-3.5 w-3.5" />
        {eyebrow}
      </div>
      <h2 className="text-xl font-black tracking-[-0.025em] text-white sm:text-2xl">{title}</h2>
      <p className="mt-1 max-w-2xl text-xs leading-5 text-[var(--text-secondary)]">{description}</p>
    </div>
  </div>
);

const TournamentMark = ({ name }: { name: string }) => {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .map((word) => word[0])
    .join('')
    .toUpperCase();

  return (
    <div className="grid h-12 w-12 shrink-0 place-items-center border border-[var(--border)] bg-[#0b0e11] text-sm font-black tracking-[0.08em] text-white">
      {initials || 'AV'}
    </div>
  );
};

export const Dashboard: React.FC<DashboardProps> = ({
  setCurrentTab,
  onOpenCreateLeague,
  onOpenJoinLeague,
  user,
  setActiveLeagueId,
}) => {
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

      if (error) {
        console.warn('[Dashboard] Tournament catalog error:', error.message);
        setTournaments([]);
      } else {
        setTournaments((data || []) as DashboardTournament[]);
      }

      setUserLeagues(leagues || []);
    } catch (error) {
      console.error('[Dashboard] Failed to load tournament dashboard:', error);
      setTournaments([]);
      setUserLeagues([]);
    } finally {
      setIsLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  const liveTournaments = useMemo(
    () => tournaments.filter((tournament) => tournament.dashboard_status === 'LIVE'),
    [tournaments],
  );

  const upcomingTournaments = useMemo(
    () => tournaments.filter((tournament) => tournament.dashboard_status === 'UPCOMING'),
    [tournaments],
  );

  const completedTournaments = useMemo(
    () => tournaments.filter((tournament) => tournament.dashboard_status === 'COMPLETED'),
    [tournaments],
  );

  const joinedLiveTournaments = useMemo(() => {
    if (!user?.id) return [];

    return liveTournaments
      .map((tournament) => {
        const matchingLeagues = userLeagues.filter(
          (league) => league.football_competition_id === tournament.id,
        );
        return { tournament, leagues: matchingLeagues };
      })
      .filter((entry) => entry.leagues.length > 0);
  }, [liveTournaments, userLeagues, user?.id]);

  const openJoinedTournament = (leagues: DbLeague[]) => {
    const preferredLeague =
      leagues.find((league) => league.status === 'SEASON_ACTIVE') ||
      leagues.find((league) => league.status === 'LIVE_AUCTION') ||
      leagues[0];

    if (!preferredLeague) return;
    setActiveLeagueId(preferredLeague.id);
    setCurrentTab(leagues.length > 1 ? 'leagues' : 'lobby');
  };

  if (isLoading) {
    return (
      <div className="space-y-8 py-2 animate-pulse">
        <div className="border border-[var(--border)] bg-[var(--primary-bg)] p-6 sm:p-8">
          <div className="h-3 w-28 bg-[var(--secondary-surface)]" />
          <div className="mt-4 h-10 w-2/3 max-w-xl bg-[var(--secondary-surface)]" />
          <div className="mt-3 h-4 w-1/2 max-w-md bg-[var(--secondary-surface)]" />
        </div>
        {[1, 2, 3].map((section) => (
          <div key={section}>
            <div className="mb-4 h-7 w-52 bg-[var(--secondary-surface)]" />
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {[1, 2, 3].map((card) => (
                <div key={card} className="h-48 border border-[var(--border)] bg-[var(--main-surface)]" />
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-9 pb-10">
      <section className="relative overflow-hidden border border-[var(--border)] bg-[var(--primary-bg)] px-5 py-7 sm:px-7 sm:py-9 lg:px-9">
        <div className="absolute inset-y-0 left-0 w-1 bg-[var(--accent)]" />
        <div className="max-w-3xl">
          <div className="flex items-center gap-2 text-[9px] font-black uppercase tracking-[0.2em] text-[var(--accent)]">
            <Trophy className="h-3.5 w-3.5" /> Tournament Hub
          </div>
          <h1 className="mt-3 text-3xl font-black tracking-[-0.04em] text-white sm:text-5xl">Find your next competition.</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--text-secondary)]">
            Follow the tournaments you are already playing, discover competitions that are live now, and see what is coming next.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <button
              onClick={onOpenCreateLeague}
              className="inline-flex min-h-[42px] items-center gap-2 border border-[var(--accent)] bg-[var(--accent)] px-4 text-[10px] font-black uppercase tracking-[0.09em] text-[#080a08] transition hover:bg-[var(--accent-hover)]"
            >
              <Plus className="h-3.5 w-3.5" /> Create League
            </button>
            <button
              onClick={() => onOpenJoinLeague()}
              className="inline-flex min-h-[42px] items-center gap-2 border border-[var(--border)] bg-[var(--secondary-surface)] px-4 text-[10px] font-black uppercase tracking-[0.09em] text-white transition hover:border-[var(--accent)]/45"
            >
              <LogIn className="h-3.5 w-3.5" /> Join League
            </button>
          </div>
        </div>
      </section>

      {joinedLiveTournaments.length > 0 && (
        <section>
          <SectionHeading
            eyebrow="Your competitions"
            title="Your Live Tournaments"
            description="Only tournaments where you currently have a joined AuctionVerse league appear here."
            icon={Radio}
          />
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {joinedLiveTournaments.map(({ tournament, leagues }) => (
              <button
                key={tournament.id}
                onClick={() => openJoinedTournament(leagues)}
                className="group flex min-h-[176px] flex-col justify-between border border-[var(--border)] bg-[var(--main-surface)] p-5 text-left transition hover:border-[var(--accent)]/55 hover:bg-[var(--secondary-surface)]"
              >
                <div className="flex items-start justify-between gap-4">
                  <TournamentMark name={tournament.name} />
                  <span className="inline-flex items-center gap-1.5 border border-red-500/25 bg-red-500/10 px-2 py-1 text-[8px] font-black uppercase tracking-[0.12em] text-red-400">
                    <span className="h-1.5 w-1.5 rounded-full bg-red-400" /> Live
                  </span>
                </div>
                <div className="mt-5">
                  <div className="text-lg font-black tracking-[-0.02em] text-white">{tournament.name}</div>
                  <div className="mt-1 flex items-center justify-between gap-3">
                    <span className="text-[10px] font-bold uppercase tracking-[0.11em] text-[var(--text-muted)]">
                      {tournament.season_label || 'Current season'} · {leagues.length} joined league{leagues.length === 1 ? '' : 's'}
                    </span>
                    <ArrowRight className="h-4 w-4 text-[var(--accent)] transition-transform group-hover:translate-x-0.5" />
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      <section>
        <SectionHeading
          eyebrow="Live now"
          title="Live Competitions"
          description="Tournaments currently open on AuctionVerse. Start a new league or join one with an invite code."
          icon={Compass}
        />
        {liveTournaments.length > 0 ? (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {liveTournaments.map((tournament) => (
              <div key={tournament.id} className="flex min-h-[210px] flex-col justify-between border border-[var(--border)] bg-[var(--main-surface)] p-5">
                <div>
                  <div className="flex items-start justify-between gap-4">
                    <TournamentMark name={tournament.name} />
                    <span className="inline-flex items-center gap-1.5 border border-[var(--accent)]/25 bg-[var(--accent)]/8 px-2 py-1 text-[8px] font-black uppercase tracking-[0.12em] text-[var(--accent)]">
                      <Radio className="h-3 w-3" /> Live now
                    </span>
                  </div>
                  <h3 className="mt-5 text-xl font-black tracking-[-0.025em] text-white">{tournament.name}</h3>
                  <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--text-muted)]">
                    Football · {tournament.season_label || 'Current season'}
                  </p>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-2">
                  <button
                    onClick={onOpenCreateLeague}
                    className="min-h-[40px] border border-[var(--accent)] bg-[var(--accent)] px-3 text-[9px] font-black uppercase tracking-[0.08em] text-[#080a08] transition hover:bg-[var(--accent-hover)]"
                  >
                    Create League
                  </button>
                  <button
                    onClick={() => onOpenJoinLeague()}
                    className="min-h-[40px] border border-[var(--border)] bg-[var(--secondary-surface)] px-3 text-[9px] font-black uppercase tracking-[0.08em] text-white transition hover:border-[var(--accent)]/45"
                  >
                    Join League
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="border border-[var(--border)] bg-[var(--main-surface)] p-8 text-sm text-[var(--text-muted)]">No tournaments are live right now.</div>
        )}
      </section>

      <section>
        <SectionHeading
          eyebrow="Next up"
          title="Upcoming Tournaments"
          description="These competitions are listed for visibility only. They become interactive when AuctionVerse marks them live."
          icon={CalendarClock}
        />
        {upcomingTournaments.length > 0 ? (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {upcomingTournaments.map((tournament) => (
              <div key={tournament.id} className="flex min-h-[180px] cursor-default flex-col justify-between border border-[var(--border)] bg-[var(--main-surface)] p-5 opacity-80">
                <div className="flex items-start justify-between gap-4">
                  <TournamentMark name={tournament.name} />
                  <span className="inline-flex items-center gap-1.5 border border-[var(--border)] bg-[var(--secondary-surface)] px-2 py-1 text-[8px] font-black uppercase tracking-[0.12em] text-[var(--text-muted)]">
                    <Clock3 className="h-3 w-3" /> Upcoming
                  </span>
                </div>
                <div className="mt-5">
                  <h3 className="text-lg font-black tracking-[-0.02em] text-white">{tournament.name}</h3>
                  <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.11em] text-[var(--text-muted)]">
                    Football · {tournament.season_label || 'Upcoming season'}
                  </p>
                  <div className="mt-4 border-t border-[var(--border)] pt-3 text-[9px] font-black uppercase tracking-[0.1em] text-[var(--text-muted)]">
                    Available when tournament goes live
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="border border-[var(--border)] bg-[var(--main-surface)] p-8 text-sm text-[var(--text-muted)]">No upcoming tournaments announced yet.</div>
        )}
      </section>

      <section>
        <SectionHeading
          eyebrow="Archive"
          title="Completed Tournaments"
          description="Only finished real-world tournaments appear here. Completed user leagues do not create tournament cards."
          icon={Archive}
        />
        {completedTournaments.length > 0 ? (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {completedTournaments.map((tournament) => (
              <div key={tournament.id} className="flex min-h-[168px] flex-col justify-between border border-[var(--border)] bg-[var(--main-surface)] p-5">
                <div className="flex items-start justify-between gap-4">
                  <TournamentMark name={tournament.name} />
                  <span className="inline-flex items-center gap-1.5 border border-emerald-500/20 bg-emerald-500/8 px-2 py-1 text-[8px] font-black uppercase tracking-[0.12em] text-emerald-400">
                    <CheckCircle2 className="h-3 w-3" /> Completed
                  </span>
                </div>
                <div className="mt-5">
                  <h3 className="text-lg font-black tracking-[-0.02em] text-white">{tournament.name}</h3>
                  <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.11em] text-[var(--text-muted)]">
                    {tournament.season_label || 'Completed tournament'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="border border-[var(--border)] bg-[var(--main-surface)] p-7 text-xs text-[var(--text-muted)]">
            Completed tournaments will appear here automatically once their tournament status is moved to completed.
          </div>
        )}
      </section>
    </div>
  );
};
