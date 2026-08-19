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
  onOpenAuthModal
}: AppShellProps) => {
  return (
    <div className="min-h-screen bg-[var(--canvas)] text-[var(--text-primary)] flex flex-col">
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
      <main className="flex-1 overflow-y-auto p-6">
        {children}
      </main>
    </div>
  );
};
