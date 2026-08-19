import React, { useState } from 'react';
import { Gavel, Trophy, Users, Shield, Plus, Activity, User as UserIcon, LogIn, Settings, Bell, X, Compass } from 'lucide-react';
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
  const [showNotifications, setShowNotifications] = useState<boolean>(false);
  const displayUsername = profile?.username || (user ? 'user_' + user.id.slice(0, 6) : 'Guest User');
  const userAvatar = user?.user_metadata?.avatar_url || myTeam?.avatar;

  const sampleNotifications = [
    {
      id: '1',
      title: 'Welcome to Auction Verse',
      desc: 'Real-time fantasy sports auctions powered by Supabase.',
      time: 'Just now',
      unread: true,
    },
    {
      id: '2',
      title: `Active League: ${activeLeague?.name || 'League'}`,
      desc: `Status: ${activeLeague?.status?.replace('_', ' ') || 'UPCOMING'}`,
      time: '5m ago',
      unread: false,
    },
  ];

  return (
    <header className="sticky top-0 z-40 bg-slate-900/95 backdrop-blur-md border-b border-slate-800/90 text-slate-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Brand Logo & Name */}
          <div
            onClick={() => setCurrentTab('dashboard')}
            className="flex items-center gap-3 cursor-pointer group"
          >
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-500 via-orange-500 to-emerald-500 p-0.5 shadow-lg shadow-amber-500/10 group-hover:scale-105 transition-transform">
              <div className="w-full h-full bg-slate-950 rounded-[10px] flex items-center justify-center">
                <Gavel className="w-5 h-5 text-amber-400 transform -rotate-12" />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-xl tracking-tight bg-gradient-to-r from-amber-200 via-orange-300 to-emerald-300 bg-clip-text text-transparent">
                  Auction Verse
                </span>
                <span className="hidden sm:inline-flex text-[10px] font-semibold tracking-widest px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 uppercase items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                  Live
                </span>
              </div>
              <p className="text-[11px] text-slate-400 hidden sm:block">Fantasy Sports Command Center</p>
            </div>
          </div>

          {/* Active League Switcher & Quick Actions */}
          <div className="hidden md:flex items-center gap-2 bg-slate-950/70 p-1.5 rounded-xl border border-slate-800">
            <span className="text-xs text-slate-400 px-2 font-medium">League:</span>
            {leagues && leagues.length > 0 ? (
              <select
                value={activeLeague?.id || leagues[0]?.id || ''}
                onChange={(e) => setActiveLeagueId(e.target.value)}
                className="bg-slate-900 text-slate-200 text-xs font-semibold rounded-lg px-3 py-1.5 border border-slate-700/80 focus:outline-none focus:ring-1 focus:ring-amber-500"
              >
                {leagues.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} ({l.sport})
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-xs text-slate-500 italic px-2">No active league</span>
            )}

            <button
              onClick={onOpenCreateLeague}
              className="flex items-center gap-1 text-xs font-semibold bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 px-2.5 py-1.5 rounded-lg border border-amber-500/30 transition-all cursor-pointer min-h-[36px]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create</span>
            </button>
            <button
              onClick={() => onOpenJoinLeague()}
              className="flex items-center gap-1 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-amber-400 px-2.5 py-1.5 rounded-lg border border-slate-700 transition-all cursor-pointer min-h-[36px]"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Join</span>
            </button>
          </div>

          {/* Right Section: Notifications & User Profile */}
          <div className="flex items-center gap-3">
            {/* Notifications Button */}
            <div className="relative">
              <button
                onClick={() => setShowNotifications(!showNotifications)}
                className="relative p-2 rounded-xl bg-slate-950/80 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-slate-100 transition-all min-h-[40px] min-w-[40px] flex items-center justify-center cursor-pointer"
                title="Notifications"
              >
                <Bell className="w-4 h-4 text-slate-300" />
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
              </button>

              {/* Notifications Dropdown */}
              {showNotifications && (
                <div className="absolute right-0 mt-2 w-80 bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-4 z-50 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                    <span className="text-xs font-bold text-slate-200">Notifications</span>
                    <button
                      onClick={() => setShowNotifications(false)}
                      className="text-slate-400 hover:text-slate-200"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {sampleNotifications.map((item) => (
                      <div
                        key={item.id}
                        className="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800/80 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-amber-300">{item.title}</span>
                          <span className="text-[10px] text-slate-500">{item.time}</span>
                        </div>
                        <p className="text-[11px] text-slate-400">{item.desc}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Profile / Supabase Auth Badge */}
            <button
              onClick={onOpenAuthModal}
              className="flex items-center gap-2 bg-slate-950/80 hover:bg-slate-800 px-3 py-1.5 rounded-xl border border-slate-800 transition-all text-left min-h-[40px] cursor-pointer"
            >
              {user ? (
                <img
                  src={userAvatar}
                  alt={displayUsername}
                  className="w-7 h-7 rounded-full ring-2 ring-emerald-500/40 object-cover"
                />
              ) : (
                <div className="w-7 h-7 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center font-bold text-xs">
                  <UserIcon className="w-4 h-4" />
                </div>
              )}
              <div className="hidden sm:block">
                <span className="text-xs font-bold text-slate-200 block leading-tight truncate max-w-[120px]">
                  @{displayUsername}
                </span>
                <span className="text-[10px] text-emerald-400 font-medium flex items-center gap-1">
                  {user ? 'Authenticated' : 'Sign In'}
                </span>
              </div>
              {!user && <LogIn className="w-4 h-4 text-amber-400 sm:hidden" />}
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 border-t border-slate-800/80 pt-1.5 pb-2 overflow-x-auto scrollbar-none">
          {[
            { id: 'dashboard', label: 'Dashboard', icon: Activity },
            { id: 'leagues', label: 'My Leagues', icon: Shield },
            { id: 'lobby', label: 'Active Lobby', icon: Trophy },
            { id: 'auction', label: 'Live Auction', icon: Gavel, badge: activeLeague?.status === 'LIVE_AUCTION' ? 'LIVE' : undefined },
            ...(activeLeague?.sport === 'FOOTBALL' || (activeLeague as any)?.sport === 'Football'
              ? [{ id: 'fantasy', label: 'Football Fantasy', icon: Trophy }]
              : activeLeague?.sport === 'CRICKET' || (activeLeague as any)?.sport === 'Cricket'
              ? [{ id: 'fantasy', label: 'Cricket Fantasy', icon: Trophy }]
              : activeLeague?.sport === 'BGMI' || (activeLeague as any)?.sport === 'Bgmi'
              ? [{ id: 'fantasy', label: 'BGMI Fantasy', icon: Trophy }]
              : (activeLeague?.sport || '').toUpperCase().replace('_', ' ').includes('FREE FIRE')
              ? [{ id: 'fantasy', label: 'Free Fire Fantasy', icon: Trophy }]
              : []),
            { id: 'roster', label: 'My Roster', icon: Users },
            { id: 'summary', label: 'Summary', icon: Trophy },
            { id: 'catalog', label: 'Player Pool', icon: Compass },
            { id: 'settings', label: 'Settings', icon: Settings },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = currentTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setCurrentTab(tab.id)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all relative min-h-[40px] cursor-pointer ${
                  isActive
                    ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20 font-bold'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-slate-950' : 'text-slate-400'}`} />
                <span>{tab.label}</span>
                {tab.badge && (
                  <span className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded-full uppercase tracking-wider animate-pulse ${
                    isActive ? 'bg-slate-950 text-amber-400' : 'bg-red-500/20 text-red-400 border border-red-500/30'
                  }`}>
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


