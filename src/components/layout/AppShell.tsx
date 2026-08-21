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
      <div className="pointer-events-none fixed inset-0 opacity-30 [background-image:linear-gradient(rgba(255,255,255,0.018)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.018)_1px,transparent_1px)] [background-size:48px_48px]" />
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
      <main className="relative mx-auto w-full max-w-[1500px] px-3 py-4 sm:px-5 sm:py-5 lg:px-7 lg:py-6">
        {children}
      </main>
      <footer className="relative border-t border-[var(--border)] bg-[var(--primary-bg)]">
        <div className="mx-auto flex w-full max-w-[1500px] flex-col gap-3 px-3 py-5 text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--text-muted)] sm:flex-row sm:items-center sm:justify-between sm:px-5 lg:px-7">
          <span>© 2026 AuctionVerse</span>
          <div className="flex items-center gap-4">
            <a href="/privacy/" className="transition-colors hover:text-white">Privacy Policy</a>
            <a href="/terms/" className="transition-colors hover:text-white">Terms of Service</a>
          </div>
        </div>
      </footer>
    </div>
  );
};
