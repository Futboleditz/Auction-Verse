import React from 'react';
import { BookOpen, Gavel } from 'lucide-react';
import { League } from '../types';

interface RulesViewProps {
  activeLeague: League | null;
}

type RuleSection = {
  title: string;
  items: React.ReactNode[];
};

const auctionRuleSections: RuleSection[] = [
  {
    title: 'Before the Auction',
    items: [
      'The host creates an auction by selecting a tournament, setting a budget per team, and defining the maximum squad size.',
      'All participants join the auction using an invite link or code shared by the host.',
      'Each participant owns one team. The host may also own a team.',
      'Players are drawn from the tournament player pool. The host can exclude specific players before the auction starts.',
      'Each participant can use the Draft Preparation panel to star (highlight) players they want to target. This is visible only to them.',
      'The auction cannot begin until at least two teams have joined.',
      'Only the host can start the auction. All participants see a live lobby while waiting.',
    ],
  },
  {
    title: 'During the Auction',
    items: [
      'Players are presented one at a time in a randomised order. The current player is shown on the player banner with their team, role/position, nationality, and fantasy history.',
      'The base price for every player in the initial auction is determined by the tournament. Re-auctioned players start at a reduced base price.',
      'Bidding is verbal. Participants shout/call their bids out loud, and the host tracks the highest bidder and resolves the outcome.',
      <div key="host-finalises">
        <p>The host finalises each player by:</p>
        <ol className="mt-2 space-y-1.5 pl-5 text-[13px] text-[var(--text-secondary)] list-decimal">
          <li>Selecting the winning team</li>
          <li>Entering the final sale price</li>
          <li>Clicking <span className="font-semibold text-[var(--text-primary)]">Assign</span> to confirm</li>
        </ol>
      </div>,
      "If no team bids on a player, the host clicks 'Unsold'. Unsold players are collected and offered as a group in the re-auction phase at the end.",
      'A team cannot exceed its maximum squad size. Once full, it is locked from receiving further players.',
      "A team cannot bid above its remaining budget. The host can see each team's remaining budget during the auction.",
      'The host can undo the last player assignment if a mistake was made. This removes the player from the team and returns the budget.',
      "The 'Last 4 Sold' panel updates in real-time showing the most recently sold players, which team bought them, and the price paid.",
    ],
  },
  {
    title: 'Re-Auction Phase',
    items: [
      'Once all players have been presented, unsold players are pooled for re-auction.',
      'Re-auction base price is set at a reduced level for every player.',
      'Team owners can nominate specific unsold players they want to bid on. Only nominated players enter the re-auction queue.',
      'Re-auction follows the same verbal bidding format as the main auction.',
      'Players who remain unsold after re-auction are not assigned to any team.',
    ],
  },
  {
    title: 'Captain & Vice-Captain Selection',
    items: [
      'After the auction ends, each team owner selects one Captain (C) and one Vice-Captain (VC) from their squad.',
      'Captain scores 2× their actual fantasy points for every match.',
      'Vice-Captain scores 1.5× their actual fantasy points for every match.',
      'Captain and VC selections only apply to starting XI players. Substitutes receive no multiplier.',
      'Each owner has a time window to make their selection. The host can force-complete the selection phase if needed.',
      'Captain and VC can be changed at any time through the Results page before points are locked.',
    ],
  },
  {
    title: 'After the Auction',
    items: [
      "The completed auction appears in the 'Completed Leagues' section on the tournament dashboard.",
      'Fantasy points accumulate automatically as real matches are played during the tournament.',
      'The leaderboard ranks teams by total effective points (starters only, with C/VC multipliers applied).',
      "If a starting XI size is configured, only the top N players by points count towards the team's total. The rest are substitutes and score 0 effective points.",
      'Squads and full match-by-match breakdowns are visible to all participants.',
    ],
  },
];

export const RulesView: React.FC<RulesViewProps> = ({ activeLeague }) => {
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <section className="border border-[var(--border)] bg-[var(--primary-bg)] p-5 sm:p-7">
        <div className="flex items-start gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-[var(--border)] bg-[var(--main-surface)] text-[var(--accent)]">
            <BookOpen className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-[var(--text-primary)]">Rules</h1>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              {activeLeague ? `${activeLeague.name} · Auction rules` : 'Auction rules'}
            </p>
          </div>
        </div>
      </section>

      <section className="border border-[var(--border)] bg-[var(--main-surface)]">
        <div className="flex items-center gap-2 border-b border-[var(--border)] px-5 py-4">
          <Gavel className="h-4 w-4 text-[var(--accent)]" />
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Auction</h2>
        </div>

        <div className="divide-y divide-[var(--border)]">
          {auctionRuleSections.map((section, sectionIndex) => (
            <article key={section.title} className="p-5 sm:p-6">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-[10px] text-[var(--text-muted)]">{String(sectionIndex + 1).padStart(2, '0')}</span>
                <h3 className="text-base font-semibold text-[var(--text-primary)]">{section.title}</h3>
              </div>

              <ul className="mt-4 space-y-3 pl-8">
                {section.items.map((item, itemIndex) => (
                  <li key={itemIndex} className="relative text-[13px] leading-6 text-[var(--text-secondary)]">
                    <span className="absolute -left-4 top-[10px] h-1 w-1 rounded-full bg-[var(--text-muted)]" />
                    {item}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
};
