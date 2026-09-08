import React, { useState } from 'react';
import {
  Activity,
  Bell,
  BookOpen,
  Gavel,
  LogIn,
  Plus,
  Settings,
  User as UserIcon,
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
    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[#37dfab] text-sm font-black text-white">
      AV
    </div>
    <div className="min-w-0 leading-none">
      <div className="truncate text-[14px] font-black tracking-[-0.02em] text-white sm:text-[16px]">
        Auction<span className="text-[#36dca8]">Verse</span>
      </div>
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

  const tabs = [
    { id: 'dashboard', label: 'Dashboard', icon: Activity, requiresLeague: false },
    { id: 'auction', label: 'Auctions', icon: Gavel, badge: activeLeague?.status === 'LIVE_AUCTION' ? 'LIVE' : undefined, requiresLeague: true },
    { id: 'draft', label: 'Drafts', icon: Gavel, requiresLeague: true },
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
    <header className="sticky top-0 z-40 border-b border-[#0d3472] bg-[#03122f]/95 backdrop-blur-xl">
      <div className="mx-auto max-w-[1512px] px-3 sm:px-6 lg:px-8">
        <div className="flex h-[70px] items-center justify-between gap-4">
          <button onClick={() => setCurrentTab('dashboard')} className="group flex min-w-0 items-center text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]" aria-label="Go to AuctionVerse dashboard">
            <AuctionVerseBrand />
          </button>

          <div className="hidden min-w-0 flex-1 items-center justify-center gap-2 lg:flex">
            <div className="flex min-w-0 max-w-xl flex-1 items-center border border-[#17305e] bg-[#071a3a]">
              <span className="border-r border-[#17305e] px-3 text-[11px] font-semibold text-[#8ea0bf]">League</span>
              {leagues?.length ? (
                <select value={activeLeague?.id || leagues[0]?.id || ''} onChange={(e) => setActiveLeagueId(e.target.value)} className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-[12px] font-semibold text-white outline-none focus:border-[#29d39c]">
                  {leagues.map((league) => (
                    <option key={league.id} value={league.id} className="bg-[#041126]">{league.name} · {league.sport}</option>
                  ))}
                </select>
              ) : (
                <span className="px-3 py-2.5 text-[12px] text-[#6f83ad]">No active league</span>
              )}
            </div>

            <button onClick={onOpenCreateLeague} className="flex h-10 items-center gap-1.5 bg-[#29d39c] px-4 text-[12px] shadow-[0_8px_24px_rgba(41,211,156,.12)] transition hover:bg-[#36dcaa] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c] text-[#06253c] font-black hover:bg-[#36dcaa]">
              <Plus className="h-3.5 w-3.5" /> Create League
            </button>
            <button onClick={() => onOpenJoinLeague()} className="flex h-10 items-center gap-1.5 border border-[#17305e] bg-[#0a1f45] px-4 text-[12px] font-semibold text-white transition hover:border-[#29d39c]/55 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">
              <LogIn className="h-3.5 w-3.5" /> Join League
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="relative">
              <button onClick={() => setShowNotifications((value) => !value)} className="relative grid h-10 w-10 place-items-center border border-[#17305e] bg-[#071a3a] text-[#a8b4ca] transition hover:border-[#29d39c]/50 hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]" aria-label="Notifications">
                <Bell className="h-4 w-4" />
              </button>
              {showNotifications && (
                <div className="absolute right-0 mt-2 w-[min(320px,calc(100vw-24px))] border border-[#17305e] bg-[#041126] p-3 shadow-2xl shadow-black/30">
                  <div className="mb-2 flex items-center justify-between border-b border-[#17305e] pb-2">
                    <span className="text-[13px] font-bold text-white">Notifications</span>
                    <button onClick={() => setShowNotifications(false)} className="text-[#6f83ad] hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"><X className="h-4 w-4" /></button>
                  </div>
                  <div className="border border-[#17305e] bg-[#071a3a] p-4 text-center">
                    <div className="text-[12px] font-bold text-white">No new notifications</div>
                    <p className="mt-1 text-[#a8b4ca] text-[13px] leading-6">Real league alerts will appear here when notification data is connected.</p>
                  </div>
                </div>
              )}
            </div>

            <button onClick={onOpenAuthModal} className="flex h-10 items-center gap-2 border border-[#17305e] bg-[#071a3a] px-2.5 transition hover:border-[#29d39c]/50 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">
              {user && userAvatar ? (
                <img src={userAvatar} alt={displayUsername} className="h-7 w-7 rounded-full object-cover ring-1 ring-[#29d39c]/45" />
              ) : (
                <div className="grid h-7 w-7 place-items-center rounded-full bg-[#29d39c]/10 text-[#29d39c]"><UserIcon className="h-4 w-4" /></div>
              )}
              <div className="hidden text-left sm:block">
                <span className="block max-w-[110px] truncate text-[11px] font-bold text-white">@{displayUsername}</span>
                <span className="block text-[11px] font-medium text-[#6f83ad]">{user ? 'Manager' : 'Sign in'}</span>
              </div>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 border-t border-[#17305e] py-2 lg:hidden">
          <button onClick={onOpenCreateLeague} className="flex h-10 items-center justify-center gap-2 bg-[#29d39c] px-3 text-[12px] transition active:scale-[0.99] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c] text-[#06253c] font-black hover:bg-[#36dcaa]">
            <Plus className="h-3.5 w-3.5" /> Create League
          </button>
          <button onClick={() => onOpenJoinLeague()} className="flex h-10 items-center justify-center gap-2 border border-[#17305e] bg-[#0a1f45] px-3 text-[12px] font-semibold text-white transition active:scale-[0.99] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">
            <LogIn className="h-3.5 w-3.5" /> Join League
          </button>
        </div>

        <div className="flex items-center gap-0 overflow-x-auto border-t border-[#17305e] scrollbar-none">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = currentTab === tab.id || (tab.id === 'settings' && currentTab === 'league-settings');
            const unavailable = tab.requiresLeague && !activeLeague;
            return (
              <button
                key={tab.id}
                onClick={() => handleTabClick(tab.id, tab.requiresLeague)}
                title={unavailable ? 'Create or join a league first' : undefined}
                className={`relative flex min-h-[44px] shrink-0 items-center gap-2 border-b-2 px-3 text-[12px] transition sm:px-4 ${active ? 'border-[#29d39c] font-bold text-white' : 'border-transparent font-semibold text-[#6f83ad] hover:text-[#d9e4ff]'} ${unavailable ? 'opacity-45' : ''}`}
              >
                <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#29d39c]' : ''}`} />
                <span>{tab.label}</span>
                {tab.badge && <span className="border border-red-500/35 bg-red-500/10 px-1.5 py-0.5 text-[11px] font-bold tracking-normal text-red-400">{tab.badge}</span>}
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
};
