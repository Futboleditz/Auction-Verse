import React, { useState, useEffect, useCallback } from 'react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import { Activity, Check, Copy, Gauge, Shield, Trophy, Users, Wallet, Zap } from 'lucide-react';
import { League, Team, Player } from '../types';
import { Profile } from '../lib/supabase';
import {
  DbLeague,
  JoinedTeamWithManager,
  DetailedAuctionBid,
  fetchTeamsWithManagersFromDb,
  fetchProfileByIdFromDb,
  fetchUserLeaguesFromDb,
  fetchRecentBidsForLeagueFromDb,
} from '../lib/db';
import { Button } from './ui/Button';
import { getSportTerminology } from '../lib/utils';

const Panel = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => (
  <div className={`bg-[var(--main-surface)] border border-[var(--border)] ${className}`}>{children}</div>
);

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

export const Dashboard: React.FC<DashboardProps> = ({
  activeLeague,
  myTeam,
  setCurrentTab,
  onOpenCreateLeague,
  onOpenJoinLeague,
  user,
}) => {
  const [userLeagues, setUserLeagues] = useState<DbLeague[]>([]);
  const [leagueTeams, setLeagueTeams] = useState<JoinedTeamWithManager[]>([]);
  const [recentBids, setRecentBids] = useState<DetailedAuctionBid[]>([]);
  const [isCopied, setIsCopied] = useState(false);
  const [commissionerName, setCommissionerName] = useState('Host');

  const terms = getSportTerminology(activeLeague?.sport || '');

  const loadDashboardData = useCallback(async () => {
    if (user?.id) {
      const dbLeagues = await fetchUserLeaguesFromDb(user.id);
      setUserLeagues(dbLeagues);
    }

    if (activeLeague?.id) {
      const teamsWithMgrs = await fetchTeamsWithManagersFromDb(activeLeague.id);
      setLeagueTeams(teamsWithMgrs);
      const bids = await fetchRecentBidsForLeagueFromDb(activeLeague.id, 8);
      setRecentBids(bids);

      if (activeLeague.commissionerId) {
        const commProf = await fetchProfileByIdFromDb(activeLeague.commissionerId);
        if (commProf) setCommissionerName(commProf);
      }
    }
  }, [user?.id, activeLeague?.id, activeLeague?.commissionerId]);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  const handleCopyInviteCode = () => {
    if (!activeLeague?.inviteCode) return;
    navigator.clipboard.writeText(activeLeague.inviteCode);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 1800);
  };

  if (!activeLeague) {
    return (
      <div className="max-w-4xl mx-auto py-20 px-4">
        <Panel className="p-8 sm:p-12 text-center border-t-2 border-t-[var(--accent)]">
          <div className="w-14 h-14 mx-auto mb-5 border border-[var(--border)] bg-[var(--secondary-surface)] flex items-center justify-center">
            <Shield className="w-6 h-6 text-[var(--accent)]" />
          </div>
          <p className="text-[10px] uppercase tracking-[0.25em] text-[var(--accent)] font-black mb-2">Auction Verse</p>
          <h2 className="text-3xl sm:text-4xl font-black uppercase tracking-tight text-[var(--text-primary)]">Build Your First League</h2>
          <p className="mt-3 text-sm text-[var(--text-secondary)] max-w-xl mx-auto">Create a private competition or enter an invite code to join an existing room.</p>
          <div className="mt-7 flex flex-col sm:flex-row justify-center gap-3">
            <Button onClick={onOpenCreateLeague}>Create League</Button>
            <Button variant="secondary" onClick={() => onOpenJoinLeague()}>Join League</Button>
          </div>
        </Panel>
      </div>
    );
  }

  const isLive = activeLeague.status === 'LIVE_AUCTION';
  const statusLabel = activeLeague.status.replaceAll('_', ' ');

  return (
    <div className="space-y-5">
      <section className="relative overflow-hidden border border-[var(--border)] bg-[var(--primary-bg)]">
        <div className="absolute inset-y-0 left-0 w-1.5 bg-[var(--accent)]" />
        <div className="p-5 sm:p-7 lg:p-8 grid lg:grid-cols-[1fr_auto] gap-6 items-end">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-4">
              <span className="text-[10px] font-black uppercase tracking-[0.18em] text-[var(--accent)]">{activeLeague.sport}</span>
              <span className="w-1 h-1 bg-[var(--text-muted)] rounded-full" />
              <span className={`text-[10px] font-black uppercase tracking-[0.18em] ${isLive ? 'text-[var(--critical)]' : 'text-[var(--text-secondary)]'}`}>{statusLabel}</span>
            </div>
            <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black uppercase tracking-[-0.04em] text-[var(--text-primary)] leading-none truncate">{activeLeague.name}</h1>
            <div className="mt-4 flex items-center gap-3 text-xs text-[var(--text-secondary)] flex-wrap">
              <span>Commissioner <strong className="text-[var(--text-primary)]">{commissionerName}</strong></span>
              <span className="hidden sm:inline text-[var(--text-muted)]">•</span>
              <span>{userLeagues.length} league{userLeagues.length === 1 ? '' : 's'} in your account</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row gap-2 w-full lg:w-auto">
            <Button onClick={() => setCurrentTab(isLive ? 'auction' : 'lobby')} className="bg-[var(--accent)] text-[var(--canvas)] hover:bg-[var(--accent-hover)] font-black uppercase tracking-wider">
              {isLive ? <Zap className="w-4 h-4 mr-2" /> : <Trophy className="w-4 h-4 mr-2" />}
              {isLive ? 'Enter Auction' : 'Open League'}
            </Button>
            <Button variant="secondary" onClick={handleCopyInviteCode} className="font-bold uppercase tracking-wider">
              {isCopied ? <Check className="w-4 h-4 mr-2" /> : <Copy className="w-4 h-4 mr-2" />}
              {isCopied ? 'Copied' : activeLeague.inviteCode}
            </Button>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 xl:grid-cols-4 border-y border-l border-[var(--border)] bg-[var(--main-surface)]">
        {[
          { label: 'Teams Joined', value: `${leagueTeams.length}/${activeLeague.maxTeams}`, icon: Users },
          { label: 'Your Budget', value: `${myTeam?.remaining_budget ?? 0} ${terms.currencyUnit}`, icon: Wallet },
          { label: 'Squad Limit', value: `${activeLeague.maxSquadSize}`, icon: Gauge },
          { label: 'Invite Code', value: activeLeague.inviteCode, icon: Copy },
        ].map(({ label, value, icon: Icon }) => (
          <div key={label} className="p-4 sm:p-5 border-r border-b xl:border-b-0 border-[var(--border)] min-w-0">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[9px] uppercase tracking-[0.17em] font-black text-[var(--text-muted)]">{label}</span>
              <Icon className="w-4 h-4 text-[var(--accent)] shrink-0" />
            </div>
            <div className="mt-3 text-xl sm:text-2xl font-black text-[var(--text-primary)] truncate">{value}</div>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-[1.45fr_0.55fr] gap-5">
        <Panel>
          <div className="px-4 sm:px-5 py-4 border-b border-[var(--border)] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-[var(--accent)]" />
              <h2 className="text-xs font-black uppercase tracking-[0.18em] text-[var(--text-primary)]">Market Activity</h2>
            </div>
            <span className="text-[9px] uppercase tracking-widest text-[var(--text-muted)]">Latest bids</span>
          </div>

          {recentBids.length ? (
            <div className="divide-y divide-[var(--border)]">
              {recentBids.map((bid, index) => (
                <div key={bid.id} className="grid grid-cols-[32px_1fr_auto] sm:grid-cols-[36px_1fr_auto_160px] items-center gap-3 px-4 sm:px-5 py-3.5 hover:bg-[var(--secondary-surface)] transition-colors">
                  <div className="text-[10px] font-black text-[var(--text-muted)] tabular-nums">{String(index + 1).padStart(2, '0')}</div>
                  <div className="min-w-0">
                    <div className="font-extrabold text-sm text-[var(--text-primary)] truncate">{bid.player_name}</div>
                    <div className="sm:hidden text-[10px] uppercase tracking-wider text-[var(--text-muted)] truncate">{bid.team_name}</div>
                  </div>
                  <div className="font-mono font-black text-sm text-[var(--accent)] whitespace-nowrap">{Number(bid.bid_amount).toFixed(1)} {terms.currencyUnit}</div>
                  <div className="hidden sm:block text-right text-[10px] uppercase tracking-wider font-bold text-[var(--text-secondary)] truncate">{bid.team_name}</div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-10 text-center text-sm text-[var(--text-muted)]">No bidding activity yet.</div>
          )}
        </Panel>

        <Panel className="p-5 sm:p-6 flex flex-col justify-between min-h-[220px]">
          <div>
            <p className="text-[9px] uppercase tracking-[0.2em] font-black text-[var(--accent)]">Command Center</p>
            <h3 className="mt-2 text-2xl font-black uppercase tracking-tight text-[var(--text-primary)]">Your League</h3>
            <p className="mt-2 text-xs leading-5 text-[var(--text-secondary)]">Jump straight into the room, review your squad, or manage the competition from one place.</p>
          </div>
          <div className="mt-6 grid grid-cols-2 gap-2">
            <button onClick={() => setCurrentTab('lobby')} className="border border-[var(--border)] bg-[var(--secondary-surface)] hover:border-[var(--accent)] px-3 py-3 text-[10px] font-black uppercase tracking-wider text-[var(--text-primary)] transition-colors">Lobby</button>
            <button onClick={() => setCurrentTab('roster')} className="border border-[var(--border)] bg-[var(--secondary-surface)] hover:border-[var(--accent)] px-3 py-3 text-[10px] font-black uppercase tracking-wider text-[var(--text-primary)] transition-colors">My Squad</button>
          </div>
        </Panel>
      </div>
    </div>
  );
};
