import React, { useState } from 'react';
import { BookOpen, Gavel, ListOrdered, ShieldCheck } from 'lucide-react';
import { League } from '../types';

interface RulesViewProps {
  activeLeague: League | null;
}

type RuleSection = {
  title: string;
  items: React.ReactNode[];
};

const generalRuleSections: RuleSection[] = [
  {
    title: 'Team Ownership',
    items: [
      'Each participant controls one team within a league. The host may also own and manage a team.',
      'A participant cannot control multiple teams in the same league.',
      'Players can belong to only one team within the same league at a time.',
      'Squad limits and lineup requirements are determined by the settings chosen for that league.',
      'Team owners are responsible for managing their own squad, Starting XI, Captain, and Vice-Captain selections where those features apply.',
    ],
  },
  {
    title: 'Scoring & Points',
    items: [
      'Fantasy points are calculated based on real match performance using the in-app scoring system. View the full breakdown under Scoring System in your profile menu.',
      'Points update automatically after each match is processed.',
      'Only players in the Starting XI count towards a team\'s leaderboard total. Substitutes accumulate points but these are not counted unless the Starting XI is not configured.',
      'Captain (2×) and Vice-Captain (1.5×) multipliers are applied after the base points are calculated.',
      'Negative points are possible depending on the sport, including events such as disciplinary cards, goals conceded, or ducks.',
      'Where a league uses a configurable scoring system, the scoring rules selected for that league are the rules used for its leaderboard.',
    ],
  },
  {
    title: 'Fair Play',
    items: [
      'All verbal bids during an auction must be made clearly and in good faith. The host\'s decision on who wins a bid is final.',
      'A team cannot intentionally let their budget run to zero to block other teams. The host may intervene at their discretion.',
      'Collusion between teams, including secret pre-agreements on bidding or picks, is against the spirit of the game.',
      'The host should remain neutral if they own a team. Using host controls to unfairly advantage their own squad is not permitted.',
      'Participants should not exploit technical issues, duplicate sessions, or obvious interface errors to gain an unfair advantage.',
    ],
  },
  {
    title: 'Technical Notes',
    items: [
      'All auction state is synced in real time via Supabase. If a participant\'s screen falls out of sync, refreshing the page will re-sync their state.',
      'If the host disconnects mid-auction, the auction pauses. Any participant can notify the host to reconnect and continue.',
      'The undo function is available to the host for the most recent assignment only. It cannot be used to undo multiple steps.',
      'Temporary connection problems do not change confirmed assignments or completed draft picks already saved by the system.',
      'If a disagreement is caused by a visible technical issue, the host should resolve it before play continues.',
    ],
  },
];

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
      'Before starting, the host should confirm that the tournament, budgets, squad limits, and eligible player pool are correct.',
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
      'A player is considered assigned only after the host confirms the winning team and final sale price.',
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

const draftRuleSections: RuleSection[] = [
  {
    title: 'Before the Draft',
    items: [
      'The host creates a draft league by selecting the tournament and setting the maximum squad size.',
      'Participants join using the invite link or league code shared by the host. Each participant controls one team, and the host may also participate.',
      'The draft uses the tournament player pool, and only eligible players can be selected.',
      'The draft cannot begin until at least two teams have joined.',
      'Before the first pick, the draft order is established for all joined teams. That order becomes the basis of the snake draft.',
      'Only the host can start the draft. Until then, participants remain in the live lobby and can review the available player pool.',
    ],
  },
  {
    title: 'During the Draft',
    items: [
      <div key="snake-format">
        <p>The draft follows a snake format: teams pick in order (1→N) in odd rounds, and reverse order (N→1) in even rounds.</p>
        <ul className="mt-2 space-y-1.5 pl-5 text-[13px] text-[var(--text-secondary)] list-disc">
          <li>Round 1: Team 1 picks first, Team N picks last.</li>
          <li>Round 2: Team N picks first, Team 1 picks last.</li>
          <li>This continues until all picks are complete.</li>
        </ul>
      </div>,
      'Only the team whose turn it is can make a pick. All other participants watch the draft update in real time.',
      'The active team can search and filter the player pool by name, role/position, or team to find their desired pick.',
      'Once a player is picked, they are removed from the available pool and cannot be selected by another team.',
      'There is no time limit per pick by default. The host manages the pace verbally.',
      'The draft board shows all picks made so far, organised by round and team.',
      'The draft continues until every team reaches the configured squad size or all required picks have been completed.',
    ],
  },
  {
    title: 'After the Draft',
    items: [
      'Once all picks are complete, the draft is locked and squads are finalised.',
      'Scoring, leaderboard, and Captain/Vice-Captain selection work identically to Auction Mode.',
      'Each team owner selects one Captain (C) and one Vice-Captain (VC). Captain scores 2× and Vice-Captain scores 1.5× their actual fantasy points when the selected player is part of the scoring lineup.',
      'Draft squads appear in the Results page with full player breakdowns and match-by-match scores.',
      'Fantasy points accumulate automatically as real tournament matches are played, using the scoring system selected for the league.',
      'All participants can view final squads, standings, and scoring breakdowns after the draft is complete.',
    ],
  },
];

export const RulesView: React.FC<RulesViewProps> = ({ activeLeague }) => {
  const [mode, setMode] = useState<'general' | 'auction' | 'draft'>('general');
  const sections = mode === 'general' ? generalRuleSections : mode === 'auction' ? auctionRuleSections : draftRuleSections;
  const ModeIcon = mode === 'general' ? ShieldCheck : mode === 'auction' ? Gavel : ListOrdered;
  const modeLabel = mode === 'general' ? 'General' : mode === 'auction' ? 'Auction' : 'Draft';

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <section className="border border-[var(--border)] bg-[var(--primary-bg)] p-5 sm:p-7">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-none border border-[var(--border)] bg-[var(--main-surface)] text-[var(--accent)] shadow-[0_18px_35px_rgba(0,0,0,.22)]">
              <BookOpen className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-[var(--text-primary)] av-page-title">Rules</h1>
              <p className="mt-1 text-[var(--text-secondary)] text-[13px] leading-6">
                {activeLeague ? `${activeLeague.name} · ${modeLabel} rules` : `${modeLabel} rules`}
              </p>
            </div>
          </div>

          <div className="inline-flex w-fit border border-[var(--border)] bg-[var(--main-surface)] p-1 shadow-[0_18px_35px_rgba(0,0,0,.22)]">
            <button
              onClick={() => setMode('general')}
              className={`px-4 py-2 text-xs font-semibold transition ${mode === 'general' ? 'bg-[var(--text-primary)] text-[var(--canvas)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}
            >
              General
            </button>
            <button
              onClick={() => setMode('auction')}
              className={`px-4 py-2 text-xs font-semibold transition ${mode === 'auction' ? 'bg-[var(--text-primary)] text-[var(--canvas)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}
            >
              Auction
            </button>
            <button
              onClick={() => setMode('draft')}
              className={`px-4 py-2 text-xs font-semibold transition ${mode === 'draft' ? 'bg-[var(--text-primary)] text-[var(--canvas)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}
            >
              Draft
            </button>
          </div>
        </div>
      </section>

      <section className="border border-[var(--border)] bg-[var(--main-surface)] shadow-[0_18px_35px_rgba(0,0,0,.22)]">
        <div className="flex items-center gap-2 border-b border-[var(--border)] px-5 py-4">
          <ModeIcon className="h-4 w-4 text-[var(--accent)]" />
          <div>
            <h2 className="text-[var(--text-primary)] av-card-title">
              {mode === 'general' ? 'General Rules' : mode === 'auction' ? 'Auction Mode' : 'Draft Mode'}
            </h2>
            {mode === 'general' && <p className="mt-0.5 text-[var(--text-muted)] text-[13px] leading-6">Applies to all modes</p>}
            {mode === 'draft' && <p className="mt-0.5 text-[var(--text-muted)] text-[13px] leading-6">Snake draft · pick in turns</p>}
          </div>
        </div>

        <div className="divide-y divide-[var(--border)]">
          {sections.map((section, sectionIndex) => (
            <article key={section.title} className="p-5 sm:p-6">
              <div className="flex items-baseline gap-3">
                <span className="[font-family:var(--font-body)] tabular-nums text-[11px] text-[var(--text-muted)]">{String(sectionIndex + 1).padStart(2, '0')}</span>
                <h3 className="text-[var(--text-primary)] av-card-title">{section.title}</h3>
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
