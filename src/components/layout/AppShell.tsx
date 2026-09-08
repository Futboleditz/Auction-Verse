import React, { useEffect, useRef } from 'react';
import { Navbar } from '../Navbar';
import { League, Team } from '../../types';
import { User as SupabaseUser } from '@supabase/supabase-js';
import { Profile } from '../../lib/supabase';

interface AppShellProps {
  children: React.ReactNode;
  activeTab: string;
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

const LAST_TAB_KEY = 'auctionverse:last-tab';
const LAST_LEAGUE_KEY = 'auctionverse:last-league-id';

const RESTORABLE_TABS = new Set([
  'dashboard',
  'auction-league',
  'lobby',
  'settings',
  'league-settings',
  'auction',
  'leadership',
  'draft',
  'rules',
  'catalog',
  'roster',
  'summary',
  'fantasy',
  'leagues',
]);

export const AppShell = ({
  children,
  activeTab,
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
}: AppShellProps) => {
  const restoredTabRef = useRef(false);
  const restoredLeagueRef = useRef(false);

  useEffect(() => {
    if (restoredTabRef.current) return;
    restoredTabRef.current = true;

    try {
      const savedTab = window.localStorage.getItem(LAST_TAB_KEY);
      if (savedTab && RESTORABLE_TABS.has(savedTab) && savedTab !== activeTab) {
        setCurrentTab(savedTab);
      }
    } catch (error) {
      console.warn('[AppShell] Could not restore last tab:', error);
    }
  }, [activeTab, setCurrentTab]);

  useEffect(() => {
    if (restoredLeagueRef.current || leagues.length === 0) return;

    try {
      const savedLeagueId = window.localStorage.getItem(LAST_LEAGUE_KEY);
      if (savedLeagueId && leagues.some((league) => league.id === savedLeagueId)) {
        setActiveLeagueId(savedLeagueId);
      }
    } catch (error) {
      console.warn('[AppShell] Could not restore last league:', error);
    } finally {
      restoredLeagueRef.current = true;
    }
  }, [leagues, setActiveLeagueId]);

  useEffect(() => {
    if (!restoredTabRef.current) return;
    try {
      if (RESTORABLE_TABS.has(activeTab)) {
        window.localStorage.setItem(LAST_TAB_KEY, activeTab);
      }
    } catch (error) {
      console.warn('[AppShell] Could not save current tab:', error);
    }
  }, [activeTab]);

  useEffect(() => {
    if (!restoredLeagueRef.current || !activeLeague?.id) return;
    try {
      window.localStorage.setItem(LAST_LEAGUE_KEY, activeLeague.id);
    } catch (error) {
      console.warn('[AppShell] Could not save current league:', error);
    }
  }, [activeLeague?.id]);

  return (
    <div className="av-app-shell flex min-h-screen flex-col bg-[var(--canvas)] text-[var(--text-primary)]">
      <Navbar
        currentTab={activeTab}
        setCurrentTab={setCurrentTab}
        activeLeague={activeLeague!}
        leagues={leagues}
        setActiveLeagueId={setActiveLeagueId}
        myTeam={myTeam!}
        onOpenCreateLeague={onOpenCreateLeague}
        onOpenJoinLeague={onOpenJoinLeague}
        user={user}
        profile={profile}
        onOpenAuthModal={onOpenAuthModal}
      />
      <main className="relative mx-auto w-full flex-1 max-w-[1512px] px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
        <div className="pointer-events-none absolute inset-x-4 top-0 -z-0 h-56 bg-[radial-gradient(circle_at_50%_0%,rgba(21,158,244,.07),transparent_68%)] sm:inset-x-6 lg:inset-x-8" />
        <div className="relative z-10">{children}</div>
      </main>
      <footer className="border-t border-[#12305f] bg-[#041126]">
        <div className="mx-auto flex w-full max-w-[1512px] flex-col gap-3 px-4 py-6 text-[11px] font-medium text-[#6f82a5] sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <span>© 2026 AuctionVerse</span>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <a href="/help/" className="transition-colors hover:text-white">Help</a>
            <a href="/support/" className="transition-colors hover:text-white">Support</a>
            <a href="/privacy/" className="transition-colors hover:text-white">Privacy</a>
            <a href="/terms/" className="transition-colors hover:text-white">Terms</a>
            <a href="/cookie-policy/" className="transition-colors hover:text-white">Cookies</a>
            <a href="/security/" className="transition-colors hover:text-white">Security</a>
          </div>
        </div>
      </footer>
    </div>
  );
};
