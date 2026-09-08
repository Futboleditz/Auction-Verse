import React, { useEffect, useState } from 'react';
import { CalendarDays, Clock3 } from 'lucide-react';
import { League } from '../types';
import { fetchUpcomingFixtures, UpcomingFixture } from '../lib/fixtures';

interface UpcomingFixturesProps {
  league: League | null;
}

const statusClasses: Record<UpcomingFixture['status'], string> = {
  Upcoming: 'border-[var(--border)] bg-[var(--secondary-surface)] text-[var(--text-secondary)]',
  Live: 'border-[var(--critical)]/40 bg-[var(--critical)]/5 text-[var(--critical)]',
  Completed: 'border-[var(--border)] bg-[var(--main-surface)] text-[var(--text-muted)]',
};

const IST_TIME_ZONE = 'Asia/Kolkata';

export const UpcomingFixtures: React.FC<UpcomingFixturesProps> = ({ league }) => {
  const [fixtures, setFixtures] = useState<UpcomingFixture[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    let isCurrent = true;
    setFixtures([]);

    if (!league || (league.sport !== 'Football' && league.sport !== 'Cricket')) {
      setIsLoading(false);
      return () => {
        isCurrent = false;
      };
    }

    setIsLoading(true);
    fetchUpcomingFixtures(league)
      .then((items) => {
        if (isCurrent) setFixtures(items);
      })
      .catch((error) => {
        console.warn('Unable to load upcoming fixtures:', error);
        if (isCurrent) setFixtures([]);
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [league?.id, league?.sport, league?.footballCompetitionId]);

  if (!league || (league.sport !== 'Football' && league.sport !== 'Cricket')) return null;

  return (
    <section aria-labelledby="upcoming-fixtures-heading" className="space-y-3">
      <div className="flex items-end justify-between gap-3 border-b border-[var(--border)] pb-3">
        <div>
          <h2 id="upcoming-fixtures-heading" className="text-[var(--text-primary)] av-card-title">Upcoming Fixtures</h2>
          <p className="mt-1 text-[var(--text-muted)] text-[13px] leading-6">{league.name} · {league.sport}</p>
        </div>
      </div>

      <div className="overflow-hidden rounded-none border border-[var(--border)] bg-[var(--main-surface)] shadow-[0_18px_35px_rgba(0,0,0,.22)]">
        {isLoading ? (
          <div className="p-8 text-center text-sm text-[var(--text-muted)]">Loading fixtures…</div>
        ) : fixtures.length === 0 ? (
          <div className="flex flex-col items-center gap-2 p-8 text-center">
            <CalendarDays className="h-5 w-5 text-[var(--text-muted)]" />
            <p className="text-[var(--text-secondary)] text-[13px] leading-6">Fixtures will appear when the tournament schedule is available.</p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {fixtures.map((fixture) => {
              const date = new Date(fixture.startsAt);
              const hasValidDate = !Number.isNaN(date.getTime());

              return (
                <article key={fixture.id} className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center">
                  <div className="min-w-0">
                    <p className="truncate font-semibold normal-case tracking-normal text-[var(--text-muted)] text-[13px] leading-6">{fixture.competitionName}</p>
                    <div className="mt-1 flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                      <span className="truncate">{fixture.homeTeam}</span>
                      <span className="text-xs font-normal text-[var(--text-muted)]">vs</span>
                      <span className="truncate">{fixture.awayTeam}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-4 text-xs text-[var(--text-secondary)] sm:justify-end">
                    <span className="flex items-center gap-1.5">
                      <CalendarDays className="h-3.5 w-3.5" />
                      {hasValidDate ? date.toLocaleDateString('en-IN', { timeZone: IST_TIME_ZONE, day: '2-digit', month: 'short', year: 'numeric' }) : 'Date TBA'}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <Clock3 className="h-3.5 w-3.5" />
                      {hasValidDate ? `${date.toLocaleTimeString('en-IN', { timeZone: IST_TIME_ZONE, hour: 'numeric', minute: '2-digit', hour12: true })} IST` : 'Time TBA'}
                    </span>
                  </div>

                  <span className={`w-fit rounded-full border px-2 py-1 text-[11px] font-semibold normal-case tracking-normal ${statusClasses[fixture.status]}`}>
                    {fixture.status}
                  </span>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
