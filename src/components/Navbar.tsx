import React, { useState } from 'react';
import {
  Activity,
  Bell,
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
  activeLeague: League;
  leagues: League[];
  setActiveLeagueId: (id: string) => void;
  myTeam: Team;
  onOpenCreateLeague: () => void;
  onOpenJoinLeague: (code?: string) => void;
  user: SupabaseUser | null;
  profile: Profile | null;
  onOpenAuthModal: () => void;
}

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
    {
      id: '1',
      title: 'Welcome to Auction Verse',
      desc: 'Your fantasy league command center is ready.',
      time: 'Now',
    },
    {
      id: '2',
      title: activeLeague?.name || 'Active League',
      desc: `Status: ${activeLeague?.status?.replace('_', ' ') || 'UPCOMING'}`,
      time: 'Live',
    },
  ];

  const tabs = [
    { id: 'dashboard', label: 'Dashboard', icon: Activity },
    { id: 'leagues', label: 'My Leagues', icon: Shield },
    { id: 'lobby', label: 'League Hub', icon: Trophy },
    { id: 'auction', label: 'Auction Room', icon: Gavel, badge: activeLeague?.status === 'LIVE_AUCTION' ? 'LIVE' : undefined },
    ...(activeLeague?.sport === 'FOOTBALL' || (activeLeague as any)?.sport === 'Football'
      ? [{ id: 'fantasy', label: 'Fantasy', icon: Trophy }]
      : activeLeague?.sport === 'CRICKET' || (activeLeague as any)?.sport === 'Cricket'
      ? [{ id: 'fantasy', label: 'Fantasy', icon: Trophy }]
      : activeLeague?.sport === 'BGMI' || (activeLeague as any)?.sport === 'Bgmi'
      ? [{ id: 'fantasy', label: 'Fantasy', icon: Trophy }]
      : (activeLeague?.sport || '').toUpperCase().replace('_', ' ').includes('FREE FIRE')
      ? [{ id: 'fantasy', label: 'Fantasy', icon: Trophy }]
      : []),
    { id: 'roster', label: 'My Squad', icon: Users },
    { id: 'summary', label: 'Standings', icon: Trophy },
    { id: 'catalog', label: 'Player Pool', icon: Compass },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[#07090b]/95 backdrop-blur-xl">
      <div className="mx-auto max-w-[1500px] px-3 sm:px-5 lg:px-7">
        <div className="flex h-[68px] items-center justify-between gap-4">
          <button
            onClick={() => setCurrentTab('dashboard')}
            className="group flex min-w-0 items-center gap-3 text-left"
          >
            <div className="grid h-10 w-10 shrink-0 place-items-center border border-[var(--accent)]/45 bg-[var(--accent)] text-[#080a08] shadow-[0_0_30px_rgba(182,243,31,0.12)]">
              <Gavel className="h-5 w-5 -rotate-12" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate text-[17px] font-black uppercase tracking-[-0.02em] text-white sm:text-[19px]">
                  Auction Verse
                </span>
                <span className="hidden border border-[var(--accent)]/25 bg-[var(--accent)]/10 px-1.5 py-0.5 text-[8px] font-black uppercase tracking-[0.18em] text-[var(--accent)] sm:inline-block">
                  Live
                </span>
              </div>
              <p className="hidden text-[9px] font-semibold uppercase tracking-[0.2em] text-[var(--text-muted)] sm:block">
                Fantasy sports market
              </p>
            </div>
          </button>

          <div className="hidden min-w-0 flex-1 items-center justify-center gap-2 lg:flex">
            <div className="flex min-w-0 max-w-xl flex-1 items-center border border-[var(--border)] bg-[var(--primary-bg)]">
              <span className="border-r border-[var(--border)] px-3 text-[9px] font-black uppercase tracking-[0.16em] text-[var(--text-muted)]">
                League
              </span>
              {leagues?.length ? (
                <select
                  value={activeLeague?.id || leagues[0]?.id || ''}
                  onChange={(e) => setActiveLeagueId(e.target.value)}
                  className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-xs font-bold text-white outline-none"
                >
                  {leagues.map((league) => (
                    <option key={league.id} value={league.id} className="bg-[#0a0d10]">
                      {league.name} · {league.sport}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="px-3 py-2.5 text-xs text-[var(--text-muted)]">No active league</span>
              )}
            </div>

            <button
              onClick={onOpenCreateLeague}
              className="flex h-10 items-center gap-1.5 border border-[var(--accent)] bg-[var(--accent)] px-3 text-[10px] font-black uppercase tracking-[0.08em] text-[#080a08] transition hover:bg-[var(--accent-hover)]"
            >
              <Plus className="h-3.5 w-3.5" />
              Create
            </button>
            <button
              onClick={() => onOpenJoinLeague()}
              className="flex h-10 items-center gap-1.5 border border-[var(--border)] bg-[var(--secondary-surface)] px-3 text-[10px] font-black uppercase tracking-[0.08em] text-white transition hover:border-[var(--accent)]/45"
            >
              <LogIn className="h-3.5 w-3.5" />
              Join
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="relative">
              <button
                onClick={() => setShowNotifications((value) => !value)}
                className="relative grid h-10 w-10 place-items-center border border-[var(--border)] bg-[var(--primary-bg)] text-[var(--text-secondary)] transition hover:border-[var(--accent)]/40 hover:text-white"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
              </button>

              {showNotifications && (
                <div className="absolute right-0 mt-2 w-[320px] border border-[var(--border)] bg-[#0a0d10] p-3 shadow-2xl">
                  <div className="mb-2 flex items-center justify-between border-b border-[var(--border)] pb-2">
                    <span className="text-[10px] font-black uppercase tracking-[0.14em] text-white">Notifications</span>
                    <button onClick={() => setShowNotifications(false)} className="text-[var(--text-muted)] hover:text-white">
                      <X className="h-4 w-4" />
                    </button>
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

            <button
              onClick={onOpenAuthModal}
              className="flex h-10 items-center gap-2 border border-[var(--border)] bg-[var(--primary-bg)] px-2.5 transition hover:border-[var(--accent)]/40"
            >
              {user && userAvatar ? (
                <img src={userAvatar} alt={displayUsername} className="h-7 w-7 rounded-full object-cover ring-1 ring-[var(--accent)]/40" />
              ) : (
                <div className="grid h-7 w-7 place-items-center rounded-full bg-[var(--accent)]/10 text-[var(--accent)]">
                  <UserIcon className="h-4 w-4" />
                </div>
              )}
              <div className="hidden text-left sm:block">
                <span className="block max-w-[110px] truncate text-[10px] font-black text-white">@{displayUsername}</span>
                <span className="block text-[8px] font-bold uppercase tracking-[0.12em] text-[var(--text-muted)]">
                  {user ? 'Manager' : 'Sign in'}
                </span>
              </div>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-0 overflow-x-auto border-t border-[var(--border)] scrollbar-none">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = currentTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setCurrentTab(tab.id)}
                className={`relative flex min-h-[44px] shrink-0 items-center gap-2 border-b-2 px-3 text-[10px] font-black uppercase tracking-[0.09em] transition sm:px-4 ${
                  active
                    ? 'border-[var(--accent)] text-white'
                    : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${active ? 'text-[var(--accent)]' : ''}`} />
                <span>{tab.label}</span>
                {tab.badge && (
                  <span className="border border-red-500/35 bg-red-500/10 px-1.5 py-0.5 text-[8px] font-black text-red-400">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
};
