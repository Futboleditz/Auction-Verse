import React from 'react';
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
