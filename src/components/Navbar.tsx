import React, { useState } from 'react';
import {
  Activity,
  Bell,
  BookOpen,
  Compass,
  Gavel,
  LogIn,
  Plus,
  Settings,
  Shield,
  Trophy,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import { League, Team } from '../types';
import { Profile } from '../lib/supabase';

interface NavbarProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  activeLeague: League | null;
  leagues: League[];
  setActiveLeagueId: (id: string) => void;
  myTeam: Team | null;
  onOpenCreateLeague: () => void;
  onOpenJoinLeague: (code?: string) => void;
  user: SupabaseUser | null;
  profile: Profile | null;
  onOpenAuthModal: () => void;
}

const AuctionVerseBrand = () => (
  <div className="flex min-w-0 items-center gap-3">
    <svg viewBox="0 0 100 100" aria-hidden="true" className="h-10 w-10 shrink-0 sm:h-11 sm:w-11">
      <path d="M33,79 A34,34 0 1 1 67,79" fill="none" stroke="#FAFAF8" strokeWidth="8" strokeLinecap="round" />
      <circle cx="67" cy="79" r="9" fill="#10B981" />
    </svg>
    <div className="min-w-0 leading-none">
      <div className="truncate text-[16px] font-extrabold tracking-[-0.025em] text-white sm:text-[18px]" style={{ fontFamily: "'Unbounded', 'Inter', system-ui, sans-serif" }}>
        AuctionVerse
      </div>
      <div className="mt-1.5 hidden text-[8px] font-semibold uppercase tracking-[0.34em] text-[#878C94] sm:block">Own The Game</div>
    </div>
  </div>
);

export const Navbar: React.FC<NavbarProps> = ({
  currentTab,
  setCurrentTab,
  activeLeague,
  leagues,
  setActiveLeagueId,
  myTeam,
  onOpenCreateLeague,
  onOpenJoinLeague,
  user,
  profile,
  onOpenAuthModal,
}) => {
  const [showNotifications, setShowNotifications] = useState(false);
  const displayUsername = profile?.username || (user ? `user_${user.id.slice(0, 6)}` : 'Guest User');
  const userAvatar = user?.user_metadata?.avatar_url || myTeam?.avatar;

  const notifications = [
    { id: '1', title: 'Welcome to Auction Verse', desc: 'Your fantasy league command center is ready.', time: 'Now' },
    { id: '2', title: activeLeague?.name || 'Active League', desc: `Status: ${activeLeague?.status?.replace('_', ' ') || 'UPCOMING'}`, time: 'Live' },
  ];

  const fantasyAvailable = Boolean(activeLeague);

  const tabs = [
    { id: 'dashboard', label: 'Dashboard', icon: Activity, requiresLeague: false },
    { id: 'leagues', label: 'My Leagues', icon: Shield, requiresLeague: false },
    { id: 'lobby', label: 'League Hub', icon: Trophy, requiresLeague: true },
    { id: 'auction', label: 'Auctions', icon: Gavel, badge: activeLeague?.status === 'LIVE_AUCTION' ? 'LIVE' : undefined, requiresLeague: true },
    { id: 'draft', label: 'Drafts', icon: Gavel, requiresLeague: true },
    ...(fantasyAvailable ? [{ id: 'fantasy', label: 'Fantasy', icon: Trophy, requiresLeague: true }] : []),
    { id: 'roster', label: 'My Squad', icon: Users, requiresLeague: true },
    { id: 'summary', label: 'Standings', icon: Trophy, requiresLeague: true },
    { id: 'catalog', label: 'Player Pool', icon: Compass, requiresLeague: true },
    { id: 'rules', label: 'Rules', icon: BookOpen, requiresLeague: true },
    { id: 'settings', label: 'Settings', icon: Settings, requiresLeague: false },
  ];

  const handleTabClick = (tabId: string, requiresLeague: boolean) => {
    if (requiresLeague && !activeLeague) {
      setCurrentTab('leagues');
      return;
    }
    setCurrentTab(tabId);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[#07090b]/95 backdrop-blur-xl">
      <div className="mx-auto max-w-[1500px] px-3 sm:px-5 lg:px-7">
        <div className="flex h-[68px] items-center justify-between gap-4">
          <button onClick={() => setCurrentTab('dashboard')} className="group flex min-w-0 items-center text-left" aria-label="Go to AuctionVerse dashboard">
            <AuctionVerseBrand />
          </button>

          <div className="hidden min-w-0 flex-1 items-center justify-center gap-2 lg:flex">
            <div className="flex min-w-0 max-w-xl flex-1 items-center border border-[var(--border)] bg-[var(--primary-bg)]">
              <span className="border-r border-[var(--border)] px-3 text-[9px] font-black uppercase tracking-[0.16em] text-[var(--text-muted)]">League</span>
              {leagues?.length ? (
                <select value={activeLeague?.id || leagues[0]?.id || ''} onChange={(e) => setActiveLeagueId(e.target.value)} className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-xs font-bold text-white outline-none">
                  {leagues.map((league) => (
                    <option key={league.id} value={league.id} className="bg-[#0a0d10]">{league.name} · {league.sport}</option>
                  ))}
                </select>
              ) : (
                <span className="px-3 py-2.5 text-xs text-[var(--text-muted)]">No active league</span>
              )}
            </div>

            <button onClick={onOpenCreateLeague} className="flex h-10 items-center gap-1.5 border border-[var(--accent)] bg-[var(--accent)] px-3 text-[10px] font-black uppercase tracking-[0.08em] text-[#080a08] transition hover:bg-[var(--accent-hover)]">
              <Plus className="h-3.5 w-3.5" /> Create
            </button>
            <button onClick={() => onOpenJoinLeague()} className="flex h-10 items-center gap-1.5 border border-[var(--border)] bg-[var(--secondary-surface)] px-3 text-[10px] font-black uppercase tracking-[0.08em] text-white transition hover:border-[var(--accent)]/45">
              <LogIn className="h-3.5 w-3.5" /> Join
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="relative">
              <button onClick={() => setShowNotifications((value) => !value)} className="relative grid h-10 w-10 place-items-center border border-[var(--border)] bg-[var(--primary-bg)] text-[var(--text-secondary)] transition hover:border-[var(--accent)]/40 hover:text-white" aria-label="Notifications">
                <Bell className="h-4 w-4" />
                <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
              </button>
              {showNotifications && (
                <div className="absolute right-0 mt-2 w-[min(320px,calc(100vw-24px))] border border-[var(--border)] bg-[#0a0d10] p-3 shadow-2xl">
                  <div className="mb-2 flex items-center justify-between border-b border-[var(--border)] pb-2">
                    <span className="text-[10px] font-black uppercase tracking-[0.14em] text-white">Notifications</span>
                    <button onClick={() => setShowNotifications(false)} className="text-[var(--text-muted)] hover:text-white"><X className="h-4 w-4" /></button>
                  </div>
                  <div className="space-y-2">
                    {notifications.map((item) => (
                      <div key={item.id} className="border border-[var(--border)] bg-[var(--main-surface)] p-3">
                        <div className="flex items-center justify-between gap-3">
                          <span className="truncate text-xs font-extrabold text-white">{item.title}</span>
                          <span className="text-[9px] font-bold uppercase text-[var(--accent)]">{item.time}</span>
                        </div>
                        <p className="mt-1 text-[11px] text-[var(--text-secondary)]">{item.desc}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <button onClick={onOpenAuthModal} className="flex h-10 items-center gap-2 border border-[var(--border)] bg-[var(--primary-bg)] px-2.5 transition hover:border-[var(--accent)]/40">
              {user && userAvatar ? (
                <img src={userAvatar} alt={displayUsername} className="h-7 w-7 rounded-full object-cover ring-1 ring-[var(--accent)]/40" />
              ) : (
                <div className="grid h-7 w-7 place-items-center rounded-full bg-[var(--accent)]/10 text-[var(--accent)]"><UserIcon className="h-4 w-4" /></div>
              )}
              <div className="hidden text-left sm:block">
                <span className="block max-w-[110px] truncate text-[10px] font-black text-white">@{displayUsername}</span>
                <span className="block text-[8px] font-bold uppercase tracking-[0.12em] text-[var(--text-muted)]">{user ? 'Manager' : 'Sign in'}</span>
              </div>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 border-t border-[var(--border)] py-2 lg:hidden">
          <button onClick={onOpenCreateLeague} className="flex h-10 items-center justify-center gap-2 border border-[var(--accent)] bg-[var(--accent)] px-3 text-[10px] font-black uppercase tracking-[0.08em] text-[#080a08] transition active:scale-[0.99]">
            <Plus className="h-3.5 w-3.5" /> Create
          </button>
          <button onClick={() => onOpenJoinLeague()} className="flex h-10 items-center justify-center gap-2 border border-[var(--border)] bg-[var(--secondary-surface)] px-3 text-[10px] font-black uppercase tracking-[0.08em] text-white transition active:scale-[0.99]">
            <LogIn className="h-3.5 w-3.5" /> Join
          </button>
        </div>

        <div className="flex items-center gap-0 overflow-x-auto border-t border-[var(--border)] scrollbar-none">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = currentTab === tab.id || (tab.id === 'settings' && currentTab === 'league-settings');
            const unavailable = tab.requiresLeague && !activeLeague;
            return (
              <button
                key={tab.id}
                onClick={() => handleTabClick(tab.id, tab.requiresLeague)}
                title={unavailable ? 'Create or join a league first' : undefined}
                className={`relative flex min-h-[44px] shrink-0 items-center gap-2 border-b-2 px-3 text-[10px] font-black uppercase tracking-[0.09em] transition sm:px-4 ${active ? 'border-[var(--accent)] text-white' : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-secondary)]'} ${unavailable ? 'opacity-45' : ''}`}
              >
                <Icon className={`h-3.5 w-3.5 ${active ? 'text-[var(--accent)]' : ''}`} />
                <span>{tab.label}</span>
                {tab.badge && <span className="border border-red-500/35 bg-red-500/10 px-1.5 py-0.5 text-[8px] font-black text-red-400">{tab.badge}</span>}
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
};
