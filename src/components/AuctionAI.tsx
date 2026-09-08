import React, { useMemo, useState } from 'react';
import { Bot, Send, Sparkles } from 'lucide-react';
import { League } from '../types';
import { supabase } from '../lib/supabase';
import { fetchSquadMembersWithDetailsFromDb } from '../lib/db';

type AuctionAIProps = {
  activeLeague: League;
  teams: any[];
  myTeam: any | null;
};

const suggestions = [
  'Analyse my squad',
  'What is my biggest weakness?',
  'Compare my team with the league',
  'Give me one practical move to improve',
];

export const AuctionAI: React.FC<AuctionAIProps> = ({ activeLeague, teams, myTeam }) => {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const baseContext = useMemo(() => ({
    league: {
      id: activeLeague.id,
      name: activeLeague.name,
      sport: activeLeague.sport,
      status: activeLeague.status,
      maxTeams: activeLeague.maxTeams,
      teamsCount: teams.length,
      maxSquadSize: activeLeague.maxSquadSize,
      scoringRosterType: activeLeague.scoringRosterType ?? null,
      footballScoringRuleset: activeLeague.footballScoringRuleset ?? null,
      tradesEnabled: activeLeague.tradesEnabled !== false,
      waiversEnabled: activeLeague.waiversEnabled !== false,
    },
    myTeam: myTeam ? {
      id: myTeam.id,
      name: myTeam.team_name,
      remainingBudget: myTeam.remaining_budget,
      remainingWaiverBudget: myTeam.remaining_waiver_budget ?? null,
      playersCount: myTeam.players_count ?? null,
    } : null,
    leagueTeams: teams.map((team) => ({
      id: team.id,
      name: team.team_name,
      manager: team.manager_username ?? null,
      remainingBudget: team.remaining_budget,
      playersCount: team.players_count,
    })),
  }), [activeLeague, teams, myTeam]);

  const ask = async (preset?: string) => {
    const text = String(preset ?? question).trim();
    if (!text || loading) return;

    setQuestion(text);
    setLoading(true);
    setError('');
    setAnswer('');

    try {
      const squad = myTeam?.id ? await fetchSquadMembersWithDetailsFromDb(myTeam.id) : [];
      const context = {
        ...baseContext,
        mySquad: squad.map((member: any) => ({
          player: member.player_name,
          role: member.player_role,
          realTeamId: member.real_team ?? null,
          acquiredPrice: member.acquired_price ?? null,
          leadershipRole: member.leadership_role ?? null,
          fantasyPoints: member.fantasy_points ?? member.total_fantasy_points ?? null,
        })),
      };

      const { data, error: invokeError } = await supabase.functions.invoke('auction-ai', {
        body: { question: text, context },
      });

      if (invokeError) {
        setError('Auction AI is unavailable right now. Please try again shortly.');
        return;
      }

      if (!data?.answer) {
        setError(data?.error || 'Auction AI returned no answer.');
        return;
      }

      setAnswer(String(data.answer));
    } catch (requestError) {
      console.error(requestError);
      setError('Auction AI could not load enough league data. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="border border-[var(--border)] bg-[var(--main-surface)] p-5 sm:p-6 shadow-[0_18px_35px_rgba(0,0,0,.22)]">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-bold normal-case tracking-normal text-[var(--accent)]">
            <Sparkles className="h-4 w-4" />
            Auction AI
          </div>
          <h2 className="mt-2 text-white av-card-title">Ask your league assistant</h2>
          <p className="mt-1 max-w-2xl text-[var(--text-muted)] text-[13px] leading-6">
            Get advice from the league and squad data Auction Verse already has. AI never changes official points, H2H results, standings or auction outcomes.
          </p>
        </div>
        <div className="inline-flex w-fit items-center gap-2 border border-[var(--border)] bg-[var(--secondary-surface)] px-3 py-2 text-[11px] font-bold normal-case text-[var(--text-secondary)]">
          <Bot className="h-4 w-4" />
          Gemini powered
        </div>
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        {suggestions.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => ask(item)}
            disabled={loading}
            className="min-h-[36px] border border-[var(--border)] bg-[var(--secondary-surface)] px-3 text-[11px] font-bold normal-case text-[var(--text-secondary)] hover:text-white disabled:opacity-50 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"
          >
            {item}
          </button>
        ))}
      </div>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <textarea
          value={question}
          onChange={(event) => setQuestion(event.target.value.slice(0, 1000))}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault();
              ask();
            }
          }}
          rows={3}
          placeholder="Ask about your squad, league, waivers, trades or H2H..."
          className="min-h-[96px] flex-1 resize-none border border-[var(--border)] bg-[var(--secondary-surface)] px-4 py-3 text-sm text-white outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:border-[#29d39c]"
        />
        <button
          type="button"
          onClick={() => ask()}
          disabled={loading || !question.trim()}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 bg-[var(--accent)] px-5 text-[11px] normal-case disabled:cursor-not-allowed disabled:opacity-50 sm:self-end transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c] text-[#06253c] font-black hover:bg-[#36dcaa]"
        >
          <Send className="h-4 w-4" />
          {loading ? 'Thinking...' : 'Ask AI'}
        </button>
      </div>

      {error && (
        <div className="mt-4 border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-200">
          {error}
        </div>
      )}

      {answer && (
        <div className="mt-4 border border-[var(--border)] bg-[var(--primary-bg)] p-4 sm:p-5">
          <div className="mb-2 text-[11px] font-bold normal-case tracking-normal text-[var(--accent)]">Auction AI answer</div>
          <div className="whitespace-pre-wrap text-sm leading-6 text-[var(--text-secondary)]">{answer}</div>
        </div>
      )}
    </section>
  );
};
