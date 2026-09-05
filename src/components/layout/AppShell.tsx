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

  // Restore the exact app section after a browser refresh. This is intentionally
  // UI-navigation state only; auction/draft logic and live session state remain
  // authoritative in Supabase.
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

  // Leagues load asynchronously on startup, so restore the previous league only
  // after it is present in the user's accessible league list. This also wins over
  // App.tsx's temporary "first league" startup default.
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
    <div className="min-h-screen bg-[var(--canvas)] text-[var(--text-primary)]">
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
      <main className="relative mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 sm:py-7 lg:px-12 lg:py-10">
        {children}
      </main>
      <footer className="border-t border-white/5 bg-[#090f15]">
        <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-3 px-4 py-5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)] sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-12">
          <span>© 2026 AuctionVerse</span>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <a href="/help/" className="transition-colors hover:text-[var(--text-primary)]">Help</a>
            <a href="/support/" className="transition-colors hover:text-[var(--text-primary)]">Support</a>
            <a href="/privacy/" className="transition-colors hover:text-[var(--text-primary)]">Privacy</a>
            <a href="/terms/" className="transition-colors hover:text-[var(--text-primary)]">Terms</a>
            <a href="/cookie-policy/" className="transition-colors hover:text-[var(--text-primary)]">Cookies</a>
            <a href="/security/" className="transition-colors hover:text-[var(--text-primary)]">Security</a>
          </div>
        </div>
      </footer>
    </div>
  );
};