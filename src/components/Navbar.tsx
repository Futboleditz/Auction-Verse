import React, { useState } from 'react';
import { Activity, Bell, BookOpen, Gavel, LogIn, Plus, Settings, User as UserIcon, X } from 'lucide-react';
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

const FIGMA_LOGO = 'https://www.figma.com/api/mcp/asset/de684868-f1c6-42bf-84b8-36f04d3f4a85.png';

const AuctionVerseBrand = () => (
  <div className="h-[44px] w-[167px] overflow-hidden sm:h-[52px] sm:w-[197px]">
    <img src={FIGMA_LOGO} alt="AuctionVerse" className="h-full w-full object-cover" />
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
    <header className="sticky top-0 z-40 border-b border-[#193066] bg-[#06122F]/95 backdrop-blur-xl">
      <div className="mx-auto max-w-[1512px] px-3 sm:px-6 lg:px-10">
        <div className="flex min-h-[84px] items-center justify-between gap-4">
          <button onClick={() => setCurrentTab('dashboard')} className="group flex min-w-0 items-center text-left" aria-label="Go to AuctionVerse dashboard"><AuctionVerseBrand /></button>

          <div className="hidden min-w-0 flex-1 items-center justify-center gap-3 lg:flex">
            <div className="flex min-w-0 max-w-xl flex-1 items-center rounded-[8px] border border-[#193066] bg-[#0A1A41]">
              <span className="border-r border-[#193066] px-3 font-['Outfit'] text-[14px] font-medium text-[#6B7CA4]">League</span>
              {leagues?.length ? (
                <select value={activeLeague?.id || leagues[0]?.id || ''} onChange={(e) => setActiveLeagueId(e.target.value)} className="min-w-0 flex-1 bg-transparent px-3 py-3 font-['Quicksand'] text-[14px] font-medium text-white outline-none">
                  {leagues.map((league) => <option key={league.id} value={league.id} className="bg-[#06122F]">{league.name} · {league.sport}</option>)}
                </select>
              ) : <span className="px-3 py-3 font-['Quicksand'] text-[14px] text-[#6B7CA4]">No active league</span>}
            </div>

            <button onClick={onOpenCreateLeague} className="flex h-[46px] items-center gap-2 rounded-[8px] border border-[#70D2AF] bg-[linear-gradient(90deg,#17B57C_0%,#0E6D4A_100%)] px-4 font-['Outfit'] text-[14px] font-medium text-white"><Plus className="h-4 w-4" /> Create League</button>
            <button onClick={() => onOpenJoinLeague()} className="flex h-[46px] items-center gap-2 rounded-[8px] border border-[#70D2AF] px-4 font-['Outfit'] text-[14px] font-medium text-[#70D2AF]"><LogIn className="h-4 w-4" /> Join League</button>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="relative">
              <button onClick={() => setShowNotifications((value) => !value)} className="grid h-11 w-11 place-items-center rounded-[8px] border border-[#193066] bg-[#0A1A41] text-[#D6DEF0] transition hover:border-[#70D2AF] hover:text-white" aria-label="Notifications"><Bell className="h-4 w-4" /></button>
              {showNotifications && (
                <div className="absolute right-0 mt-2 w-[min(320px,calc(100vw-24px))] rounded-[16px] border border-[#193066] bg-[#06122F] p-3 shadow-2xl shadow-black/30">
                  <div className="mb-2 flex items-center justify-between border-b border-[#193066] pb-2"><span className="font-['Outfit'] text-[16px] font-medium text-white">Notifications</span><button onClick={() => setShowNotifications(false)} className="text-[#6B7CA4] hover:text-white"><X className="h-4 w-4" /></button></div>
                  <div className="rounded-[8px] border border-[#193066] bg-[#0A1A41] p-4 text-center"><div className="font-['Outfit'] text-[14px] font-medium text-white">No new notifications</div><p className="mt-1 font-['Quicksand'] text-[13px] leading-[1.8] text-[#D6DEF0]">Real league alerts will appear here when notification data is connected.</p></div>
                </div>
              )}
            </div>

            <button onClick={onOpenAuthModal} className="flex h-11 items-center gap-2 rounded-[8px] border border-[#193066] bg-[#0A1A41] px-2.5 transition hover:border-[#70D2AF]">
              {user && userAvatar ? <img src={userAvatar} alt={displayUsername} className="h-7 w-7 rounded-full object-cover ring-1 ring-[#70D2AF]/45" /> : <div className="grid h-7 w-7 place-items-center rounded-full bg-[#17B57C]/10 text-[#70D2AF]"><UserIcon className="h-4 w-4" /></div>}
              <div className="hidden text-left sm:block"><span className="block max-w-[110px] truncate font-['Outfit'] text-[12px] font-medium text-white">@{displayUsername}</span><span className="block font-['Quicksand'] text-[11px] text-[#6B7CA4]">{user ? 'Manager' : 'Sign in'}</span></div>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 border-t border-[#193066] py-2 lg:hidden">
          <button onClick={onOpenCreateLeague} className="flex h-10 items-center justify-center gap-2 rounded-[8px] border border-[#70D2AF] bg-[linear-gradient(90deg,#17B57C_0%,#0E6D4A_100%)] px-3 font-['Outfit'] text-[13px] font-medium text-white"><Plus className="h-3.5 w-3.5" /> Create League</button>
          <button onClick={() => onOpenJoinLeague()} className="flex h-10 items-center justify-center gap-2 rounded-[8px] border border-[#70D2AF] px-3 font-['Outfit'] text-[13px] font-medium text-[#70D2AF]"><LogIn className="h-3.5 w-3.5" /> Join League</button>
        </div>

        <div className="flex items-center gap-0 overflow-x-auto border-t border-[#193066] scrollbar-none">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = currentTab === tab.id || (tab.id === 'settings' && currentTab === 'league-settings');
            const unavailable = tab.requiresLeague && !activeLeague;
            return (
              <button key={tab.id} onClick={() => handleTabClick(tab.id, tab.requiresLeague)} title={unavailable ? 'Create or join a league first' : undefined} className={`relative flex min-h-[48px] shrink-0 items-center gap-2 border-b-2 px-4 font-['Outfit'] text-[14px] font-medium transition ${active ? 'border-[#70D2AF] text-white' : 'border-transparent text-[#6B7CA4] hover:text-[#D6DEF0]'} ${unavailable ? 'opacity-45' : ''}`}>
                <Icon className={`h-4 w-4 ${active ? 'text-[#70D2AF]' : ''}`} /><span>{tab.label}</span>{tab.badge && <span className="rounded-[8px] border border-red-500/35 bg-red-500/10 px-1.5 py-0.5 text-[11px] text-red-400">{tab.badge}</span>}
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
};
