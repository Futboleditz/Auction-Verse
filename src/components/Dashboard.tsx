import React, { useState, useEffect, useCallback } from 'react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import { Gavel, Copy, Check, Zap, Activity, Users } from 'lucide-react';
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

// Utility for flat panels
const FlatPanel = ({ children, className = "" }: { children: React.ReactNode, className?: string }) => (
  <div className={`bg-[var(--main-surface)] border border-[var(--border)] ${className}`}>
    {children}
  </div>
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
  teams,
  myTeam,
  players,
  setCurrentTab,
  onOpenCreateLeague,
  onOpenJoinLeague,
  user,
  profile,
  setActiveLeagueId,
}) => {
  const [userLeagues, setUserLeagues] = useState<DbLeague[]>([]);
  const [leagueTeams, setLeagueTeams] = useState<JoinedTeamWithManager[]>([]);
  const [recentBids, setRecentBids] = useState<DetailedAuctionBid[]>([]);
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const [commissionerName, setCommissionerName] = useState<string>('Host');

  const terms = getSportTerminology(activeLeague?.sport || '');

  const loadDashboardData = useCallback(async () => {
    if (user?.id) {
      const dbLeagues = await fetchUserLeaguesFromDb(user.id);
      setUserLeagues(dbLeagues);
    }
    if (activeLeague?.id) {
      const teamsWithMgrs = await fetchTeamsWithManagersFromDb(activeLeague.id);
      setLeagueTeams(teamsWithMgrs);

      const bids = await fetchRecentBidsForLeagueFromDb(activeLeague.id, 10);
      setRecentBids(bids);

      if (activeLeague.commissionerId) {
        const commProf = await fetchProfileByIdFromDb(activeLeague.commissionerId);
        if (commProf) {
          setCommissionerName(commProf);
        }
      }
    }
  }, [user?.id, activeLeague?.id, activeLeague?.commissionerId]);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  const handleCopyInviteCode = () => {
    if (activeLeague?.inviteCode) {
      navigator.clipboard.writeText(activeLeague.inviteCode);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    }
  };

  if (!activeLeague) {
    return (
      <div className="p-8 text-center text-[var(--text-muted)]">
        <h2 className="text-xl font-bold text-[var(--text-primary)]">No Active League</h2>
        <div className="mt-6 flex justify-center gap-4">
          <Button onClick={onOpenCreateLeague}>Create League</Button>
          <Button variant="secondary" onClick={() => onOpenJoinLeague()}>Join League</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Hero Header - Sports Broadcast Style */}
      <FlatPanel className="p-8 border-l-4 border-l-[var(--accent)]">
        <div className="flex justify-between items-start">
          <div>
            <div className="text-[10px] uppercase tracking-widest text-[var(--accent)] font-bold mb-1">
              {activeLeague.sport} • {activeLeague.status.replace('_', ' ')}
            </div>
            <h1 className="text-4xl font-black text-[var(--text-primary)] tracking-tighter uppercase mb-2">
              {activeLeague.name}
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">Commissioner: {commissionerName}</p>
          </div>
          <div className="flex gap-3">
            {activeLeague.status === 'LIVE_AUCTION' ? (
              <Button onClick={() => setCurrentTab('auction')} className="bg-[var(--accent)] text-[var(--canvas)] hover:bg-[var(--accent-hover)] font-bold">
                <Zap className="w-4 h-4 mr-2" /> Enter Auction
              </Button>
            ) : (
              <Button onClick={() => setCurrentTab('lobby')}>View Lobby</Button>
            )}
            <Button variant="secondary" onClick={handleCopyInviteCode}>
              {isCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            </Button>
          </div>
        </div>
      </FlatPanel>

      {/* Stats Table - Professional Layout */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <FlatPanel className="p-6">
          <div className="text-[10px] uppercase text-[var(--text-muted)] tracking-widest font-bold">Teams Joined</div>
          <div className="text-4xl font-black mt-2 text-[var(--text-primary)]">{leagueTeams.length} <span className='text-sm text-[var(--text-muted)] font-normal'>/ {activeLeague.maxTeams}</span></div>
        </FlatPanel>
        <FlatPanel className="p-6">
          <div className="text-[10px] uppercase text-[var(--text-muted)] tracking-widest font-bold">Invite Code</div>
          <div className="text-4xl font-black mt-2 text-[var(--accent)] font-mono tracking-widest">{activeLeague.inviteCode}</div>
        </FlatPanel>
        <FlatPanel className="p-6 flex items-center justify-between">
          <div>
            <div className="text-[10px] uppercase text-[var(--text-muted)] tracking-widest font-bold">Your Budget</div>
            <div className="text-4xl font-black mt-2 text-[var(--text-primary)]">{myTeam?.remaining_budget || 0} <span className='text-sm text-[var(--text-muted)] font-normal'>{terms.currencyUnit}</span></div>
          </div>
          <Button variant="secondary" size="sm" onClick={() => setCurrentTab('roster')}>Squad</Button>
        </FlatPanel>
      </div>

      {/* Recent Activity - Compact Feed */}
      <div className='flex items-center gap-2'>
        <Activity className='w-4 h-4 text-[var(--accent)]' />
        <h2 className="text-sm font-bold uppercase tracking-widest text-[var(--text-primary)]">Recent Bids</h2>
      </div>
      <FlatPanel>
        {recentBids.length > 0 ? (
          <div className="divide-y divide-[var(--border)]">
            {recentBids.map((bid) => (
              <div key={bid.id} className="p-4 flex justify-between items-center text-sm">
                <div className="font-bold text-[var(--text-primary)]">{bid.player_name}</div>
                <div className="font-mono text-[var(--accent)]">{Number(bid.bid_amount).toFixed(1)} {terms.currencyUnit}</div>
                <div className="text-[var(--text-muted)] text-xs uppercase tracking-wider">{bid.team_name}</div>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-8 text-center text-[var(--text-muted)] text-sm">No recent activity.</div>
        )}
      </FlatPanel>
    </div>
  );
};
