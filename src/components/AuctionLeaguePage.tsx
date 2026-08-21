import React, { useEffect, useMemo, useState } from 'react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import { ArrowLeft, ArrowLeftRight, Gavel, LayoutGrid, Shuffle, SlidersHorizontal, Trophy, Users } from 'lucide-react';
import { League } from '../types';
import { Profile } from '../lib/supabase';
import {
  DbTeam,
  DetailedSquadMember,
  JoinedTeamWithManager,
  fetchSquadMembersWithDetailsFromDb,
  fetchTeamsWithManagersFromDb,
  fetchUserTeamInLeagueFromDb,
} from '../lib/db';
import { WaiverBidding } from './WaiverBidding';
import { TradeCenterPanel } from './TradeCenterPanel';
import { AllTeamsSquadBoard } from './AllTeamsSquadBoard';
import { PlayerPoolSetup } from './PlayerPoolSetup';

interface AuctionLeaguePageProps {
  activeLeague: League;
  user: SupabaseUser | null;
  profile: Profile | null;
  setCurrentTab: (tab: string) => void;
  onBackToTournament: () => void;
}

type Tab = 'team' | 'pool' | 'hub' | 'leaderboard' | 'compare';
type HubTab = 'waivers' | 'trades';
type CompareMode = 'pair' | 'all';

export const AuctionLeaguePage: React.FC<AuctionLeaguePageProps> = ({
  activeLeague,
  user,
  setCurrentTab,
  onBackToTournament,
}) => {
  const [tab, setTab] = useState<Tab>('team');
  const [hubTab, setHubTab] = useState<HubTab>(activeLeague.waiversEnabled === false ? 'trades' : 'waivers');
  const [compareMode, setCompareMode] = useState<CompareMode>('all');
  const [teams, setTeams] = useState<JoinedTeamWithManager[]>([]);
  const [myTeam, setMyTeam] = useState<DbTeam | null>(null);
  const [mySquad, setMySquad] = useState<DetailedSquadMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [compareA, setCompareA] = useState('');
  const [compareB, setCompareB] = useState('');
  const [poolCount, setPoolCount] = useState(0);

  useEffect(() => {
    if (activeLeague.waiversEnabled === false && hubTab === 'waivers') setHubTab('trades');
  }, [activeLeague.waiversEnabled, hubTab]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const allTeams = await fetchTeamsWithManagersFromDb(activeLeague.id);
        const own = user?.id ? await fetchUserTeamInLeagueFromDb(activeLeague.id, user.id) : null;
        const squad = own ? await fetchSquadMembersWithDetailsFromDb(own.id) : [];
        if (cancelled) return;
        setTeams(allTeams);
        setMyTeam(own);
        setMySquad(squad);
        setCompareA(own?.id || allTeams[0]?.id || '');
        setCompareB(allTeams.find((team) => team.id !== (own?.id || allTeams[0]?.id))?.id || '');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [activeLeague.id, user?.id]);

  const status = (activeLeague.status || 'UPCOMING').replaceAll('_', ' ');
  const ownTeamName = myTeam?.team_name || 'Your Team';
  const captain = mySquad.find((player) => player.leadership_role === 'CAPTAIN');
  const viceCaptain = mySquad.find((player) => player.leadership_role === 'VICE_CAPTAIN');
  const teamMap = useMemo(() => new Map(teams.map((team) => [team.id, team])), [teams]);
  const teamA = teamMap.get(compareA);
  const teamB = teamMap.get(compareB);
  const isCommissioner = Boolean(user?.id && activeLeague.commissionerId === user.id);
  const poolLocked = activeLeague.status !== 'UPCOMING' || !isCommissioner;

  return (
    <div className="space-y-5 pb-12">
      <button onClick={onBackToTournament} className="inline-flex min-h-[40px] items-center gap-2 text-xs font-bold text-[var(--text-secondary)] hover:text-white">
        <ArrowLeft className="h-4 w-4" /> Back to tournament
      </button>

      <section className="border border-[var(--border)] bg-[var(--primary-bg)] p-5 sm:p-7">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="text-[9px] font-black uppercase tracking-[0.18em] text-[var(--accent)]">Auction league</div>
            <h1 className="mt-2 text-3xl font-black tracking-[-0.035em] text-white sm:text-4xl">{activeLeague.name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--text-muted)]">
              <span>{status}</span><span>•</span><span>{teams.length}/{activeLeague.maxTeams} teams</span><span>•</span><span>{activeLeague.inviteCode}</span>
              {poolCount > 0 && <><span>•</span><span>{poolCount} pool players</span></>}
            </div>
          </div>
          {activeLeague.status === 'LIVE_AUCTION' && (
            <button onClick={() => setCurrentTab('auction')} className="inline-flex min-h-[44px] items-center justify-center gap-2 border border-[var(--accent)] bg-[var(--accent)] px-4 text-[10px] font-black uppercase tracking-[0.09em] text-[#080a08]">
              <Gavel className="h-4 w-4" /> Enter Live Auction
            </button>
          )}
        </div>
      </section>

      <div className="overflow-x-auto border border-[var(--border)] bg-[var(--main-surface)] scrollbar-none">
        <div className="flex min-w-max">
          {([
            ['team', 'My Team', Users],
            ['pool', 'Player Pool', SlidersHorizontal],
            ['hub', 'Tournament Hub', LayoutGrid],
            ['leaderboard', 'Leaderboard', Trophy],
            ['compare', 'Compare', ArrowLeftRight],
          ] as const).map(([id, label, Icon]) => (
            <button key={id} onClick={() => setTab(id)} className={`flex min-h-[48px] items-center gap-2 border-b-2 px-4 text-[10px] font-black uppercase tracking-[0.09em] ${tab === id ? 'border-[var(--accent)] text-white' : 'border-transparent text-[var(--text-muted)]'}`}>
              <Icon className={`h-4 w-4 ${tab === id ? 'text-[var(--accent)]' : ''}`} /> {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'team' && (
        <section className="space-y-4">
          <div>
            <div className="text-[9px] font-black uppercase tracking-[0.12em] text-[var(--accent)]">Your squad</div>
            <h2 className="mt-1 text-2xl font-black text-white">My Team</h2>
            <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">See your purchased players, prices and leadership choices. Use Manage Team when you need to change lineup or captaincy.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label="Team" value={ownTeamName} />
            <Stat label="Squad" value={`${mySquad.length}/${activeLeague.maxSquadSize}`} />
            <Stat label="Remaining Budget" value={`${myTeam?.remaining_budget ?? 0} CR`} />
          </div>

          <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
            <div className="overflow-hidden border border-[var(--border)] bg-[var(--main-surface)]">
              <div className="border-b border-[var(--border)] px-4 py-3 text-[10px] font-black uppercase tracking-[0.12em] text-white">Squad</div>
              {loading ? <div className="h-40 animate-pulse bg-[var(--secondary-surface)]" /> : mySquad.length ? (
                <div className="divide-y divide-[var(--border)]">
                  {mySquad.map((player) => (
                    <div key={player.id} className="grid grid-cols-[1fr_auto_auto] items-center gap-3 px-4 py-3">
                      <div className="min-w-0"><div className="truncate text-sm font-extrabold text-white">{player.player_name}</div><div className="mt-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--text-muted)]">{player.player_role}</div></div>
                      <div className="text-xs font-black text-[var(--accent)]">{player.acquired_price} CR</div>
                      <div className="min-w-[28px] text-right text-[9px] font-black text-[var(--text-muted)]">{player.leadership_role === 'CAPTAIN' ? 'C' : player.leadership_role === 'VICE_CAPTAIN' ? 'VC' : ''}</div>
                    </div>
                  ))}
                </div>
              ) : <div className="p-6 text-sm text-[var(--text-muted)]">No players in your squad yet.</div>}
            </div>

            <aside className="space-y-3">
              <div className="border border-[var(--border)] bg-[var(--main-surface)] p-4">
                <div className="text-[9px] font-black uppercase tracking-[0.12em] text-[var(--accent)]">Leadership</div>
                <div className="mt-3 space-y-2 text-sm">
                  <div className="flex items-center justify-between gap-3"><span className="text-[var(--text-muted)]">Captain</span><strong className="text-white">{captain?.player_name || 'Not selected'}</strong></div>
                  <div className="flex items-center justify-between gap-3"><span className="text-[var(--text-muted)]">Vice-Captain</span><strong className="text-white">{viceCaptain?.player_name || 'Not selected'}</strong></div>
                </div>
              </div>
              <button onClick={() => setCurrentTab('roster')} className="w-full min-h-[44px] border border-[var(--border)] bg-[var(--secondary-surface)] px-4 text-[10px] font-black uppercase tracking-[0.09em] text-white">Manage Team</button>
            </aside>
          </div>
        </section>
      )}

      {tab === 'pool' && (
        <section className="space-y-4">
          <div>
            <div className="text-[9px] font-black uppercase tracking-[0.12em] text-[var(--accent)]">Before the auction</div>
            <h2 className="mt-1 text-2xl font-black text-white">Player Pool</h2>
            <p className="mt-1 max-w-2xl text-xs leading-5 text-[var(--text-muted)]">
              The commissioner decides which clubs and players can enter this league's auction. Save the pool before starting the auction.
            </p>
          </div>
          {activeLeague.footballCompetitionId && user?.id ? (
            <PlayerPoolSetup
              leagueId={activeLeague.id}
              competitionId={activeLeague.footballCompetitionId}
              userId={user.id}
              locked={poolLocked}
              onCountChange={setPoolCount}
              onSaved={setPoolCount}
            />
          ) : (
            <div className="border border-[var(--border)] bg-[var(--main-surface)] p-6 text-sm text-[var(--text-muted)]">
              Player Pool setup is available for football leagues with a selected competition.
            </div>
          )}
          {!isCommissioner && <div className="text-xs text-[var(--text-muted)]">Only the commissioner can change the pool. Managers can view the saved pool.</div>}
        </section>
      )}

      {tab === 'hub' && (
        <section className="space-y-4">
          <div>
            <div className="text-[9px] font-black uppercase tracking-[0.12em] text-[var(--accent)]">League operations</div>
            <h2 className="mt-1 text-2xl font-black text-white">Tournament Hub</h2>
            <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">Waivers help you replace players after the auction. Trades let you negotiate one-for-one swaps with another manager.</p>
          </div>
          <div className="grid grid-cols-2 gap-2 border border-[var(--border)] bg-[var(--main-surface)] p-1">
            <button disabled={activeLeague.waiversEnabled === false} onClick={() => setHubTab('waivers')} className={`min-h-[42px] text-[10px] font-black uppercase tracking-[0.09em] disabled:cursor-not-allowed disabled:opacity-35 ${hubTab === 'waivers' ? 'bg-[var(--accent)] text-[#080a08]' : 'text-[var(--text-secondary)]'}`}><Shuffle className="mr-2 inline h-4 w-4" />Waivers</button>
            <button onClick={() => setHubTab('trades')} className={`min-h-[42px] text-[10px] font-black uppercase tracking-[0.09em] ${hubTab === 'trades' ? 'bg-[var(--accent)] text-[#080a08]' : 'text-[var(--text-secondary)]'}`}><ArrowLeftRight className="mr-2 inline h-4 w-4" />Trades</button>
          </div>

          {hubTab === 'waivers' && (activeLeague.waiversEnabled === false ? (
            <div className="border border-[var(--border)] bg-[var(--main-surface)] p-6 text-sm text-[var(--text-muted)]">Waivers are disabled by the commissioner for this league.</div>
          ) : myTeam && activeLeague.footballCompetitionId ? (
            <WaiverBidding leagueId={activeLeague.id} teamId={myTeam.id} budget={Number(myTeam.remaining_waiver_budget || 0)} competitionId={activeLeague.footballCompetitionId} sport="FOOTBALL" />
          ) : (
            <div className="border border-[var(--border)] bg-[var(--main-surface)] p-6 text-sm text-[var(--text-muted)]">Waivers become available to your team when the league and competition are ready.</div>
          ))}

          {hubTab === 'trades' && <TradeCenterPanel leagueId={activeLeague.id} user={user} enabled={activeLeague.tradesEnabled !== false} />}
        </section>
      )}

      {tab === 'leaderboard' && (
        <section className="border border-[var(--border)] bg-[var(--main-surface)] p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div><div className="text-[9px] font-black uppercase tracking-[0.12em] text-[var(--accent)]">League ranking</div><h2 className="mt-1 text-2xl font-black text-white">Leaderboard</h2><p className="mt-1 text-xs text-[var(--text-muted)]">See where every manager stands in this auction league.</p></div>
            <button onClick={() => setCurrentTab('summary')} className="min-h-[42px] border border-[var(--border)] bg-[var(--secondary-surface)] px-4 text-[10px] font-black uppercase tracking-[0.09em] text-white">Open Full Leaderboard</button>
          </div>
          <div className="mt-5 divide-y divide-[var(--border)] border border-[var(--border)]">
            {teams.map((team, index) => <div key={team.id} className="grid grid-cols-[36px_1fr_auto] items-center gap-3 px-4 py-3"><span className="text-xs font-black text-[var(--text-muted)]">#{index + 1}</span><div><div className="text-sm font-extrabold text-white">{team.team_name}</div><div className="text-[10px] text-[var(--text-muted)]">@{team.manager_username || 'manager'}</div></div><span className="text-xs font-black text-[var(--accent)]">{team.players_count} players</span></div>)}
          </div>
        </section>
      )}

      {tab === 'compare' && (
        <section className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div><div className="text-[9px] font-black uppercase tracking-[0.12em] text-[var(--accent)]">Compare squads</div><h2 className="mt-1 text-2xl font-black text-white">See how teams were built.</h2><p className="mt-1 text-xs text-[var(--text-muted)]">Use Squad Board for every team at once, or Head-to-Head for a quick two-team comparison.</p></div>
            <div className="grid grid-cols-2 border border-[var(--border)] bg-[var(--main-surface)] p-1">
              <button onClick={() => setCompareMode('all')} className={`min-h-[38px] px-3 text-[9px] font-black uppercase tracking-[0.08em] ${compareMode === 'all' ? 'bg-[var(--accent)] text-[#080a08]' : 'text-[var(--text-secondary)]'}`}>Squad Board</button>
              <button onClick={() => setCompareMode('pair')} className={`min-h-[38px] px-3 text-[9px] font-black uppercase tracking-[0.08em] ${compareMode === 'pair' ? 'bg-[var(--accent)] text-[#080a08]' : 'text-[var(--text-secondary)]'}`}>Head-to-Head</button>
            </div>
          </div>

          {compareMode === 'all' ? <AllTeamsSquadBoard teams={teams} /> : <>
            <div className="grid gap-3 sm:grid-cols-2"><TeamPicker label="Team A" value={compareA} onChange={setCompareA} teams={teams} /><TeamPicker label="Team B" value={compareB} onChange={setCompareB} teams={teams} /></div>
            <div className="grid gap-3 sm:grid-cols-2"><CompareCard team={teamA} /><CompareCard team={teamB} /></div>
          </>}
        </section>
      )}
    </div>
  );
};

const Stat = ({ label, value }: { label: string; value: string }) => <div className="border border-[var(--border)] bg-[var(--main-surface)] p-4"><div className="text-[9px] font-black uppercase tracking-[0.12em] text-[var(--text-muted)]">{label}</div><div className="mt-2 truncate text-xl font-black text-white">{value}</div></div>;

const TeamPicker = ({ label, value, onChange, teams }: { label: string; value: string; onChange: (value: string) => void; teams: JoinedTeamWithManager[] }) => <label className="border border-[var(--border)] bg-[var(--main-surface)] p-4"><span className="mb-2 block text-[9px] font-black uppercase tracking-[0.12em] text-[var(--text-muted)]">{label}</span><select value={value} onChange={(e) => onChange(e.target.value)} className="w-full bg-[var(--secondary-surface)] px-3 py-3 text-sm font-bold text-white outline-none">{teams.map((team) => <option key={team.id} value={team.id}>{team.team_name}</option>)}</select></label>;

const CompareCard = ({ team }: { team?: JoinedTeamWithManager }) => <div className="border border-[var(--border)] bg-[var(--main-surface)] p-5">{team ? <><h3 className="text-xl font-black text-white">{team.team_name}</h3><div className="mt-1 text-xs text-[var(--text-muted)]">@{team.manager_username || 'manager'}</div><div className="mt-5 grid grid-cols-2 gap-3"><Stat label="Players" value={String(team.players_count)} /><Stat label="Budget" value={`${team.remaining_budget} CR`} /></div></> : <div className="text-sm text-[var(--text-muted)]">Select a team.</div>}</div>;
