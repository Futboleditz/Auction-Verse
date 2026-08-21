import React from 'react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import {
  Settings,
  User,
  Mail,
  ShieldCheck,
  LogIn,
  Trophy,
  Crown,
  ChevronRight,
  Info,
} from 'lucide-react';
import { League } from '../types';
import { Profile } from '../lib/supabase';

interface UserSettingsProps {
  user: SupabaseUser | null;
  profile: Profile | null;
  activeLeague: League | null;
  leagues: League[];
  onOpenAuthModal: () => void;
  setCurrentTab: (tab: string) => void;
}

export const UserSettings: React.FC<UserSettingsProps> = ({
  user,
  profile,
  activeLeague,
  leagues,
  onOpenAuthModal,
  setCurrentTab,
}) => {
  const isCommissioner = Boolean(
    user && activeLeague?.commissionerId && activeLeague.commissionerId === user.id
  );

  const username = profile?.username || (user ? `user_${user.id.slice(0, 6)}` : 'Guest');

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-3 py-5 sm:px-4 sm:py-7">
      <div className="border-b border-[var(--border)] pb-5">
        <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.16em] text-[var(--accent)]">
          <Settings className="h-4 w-4" />
          Settings
        </div>
        <h1 className="mt-2 text-2xl font-black tracking-tight text-white sm:text-3xl">Account & preferences</h1>
        <p className="mt-2 max-w-2xl text-sm text-[var(--text-secondary)]">
          Manage your AuctionVerse account and view your current league access. League administration stays separate and only appears for commissioners.
        </p>
      </div>

      <section className="border border-[var(--border)] bg-[var(--primary-bg)]">
        <div className="flex items-center gap-3 border-b border-[var(--border)] px-4 py-4 sm:px-5">
          <div className="grid h-9 w-9 place-items-center border border-[var(--border)] bg-[var(--secondary-surface)] text-[var(--accent)]">
            <User className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-black text-white">Your account</h2>
            <p className="text-xs text-[var(--text-muted)]">Profile, username and sign-in details</p>
          </div>
        </div>

        {user ? (
          <div className="grid gap-0 sm:grid-cols-2">
            <div className="border-b border-[var(--border)] p-4 sm:border-b-0 sm:border-r sm:p-5">
              <span className="text-[10px] font-black uppercase tracking-[0.12em] text-[var(--text-muted)]">Username</span>
              <div className="mt-1 text-sm font-extrabold text-white">@{username}</div>
            </div>
            <div className="p-4 sm:p-5">
              <span className="text-[10px] font-black uppercase tracking-[0.12em] text-[var(--text-muted)]">Email</span>
              <div className="mt-1 flex items-center gap-2 text-sm font-semibold text-white">
                <Mail className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                <span className="truncate">{user.email || 'No email available'}</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div>
              <div className="text-sm font-extrabold text-white">You are browsing as a guest</div>
              <p className="mt-1 text-xs text-[var(--text-muted)]">Sign in to manage your profile and join leagues.</p>
            </div>
            <button
              type="button"
              onClick={onOpenAuthModal}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 border border-[var(--accent)] bg-[var(--accent)] px-4 text-[10px] font-black uppercase tracking-[0.1em] text-[#080a08]"
            >
              <LogIn className="h-3.5 w-3.5" /> Sign in
            </button>
          </div>
        )}

        {user && (
          <div className="border-t border-[var(--border)] p-4 sm:p-5">
            <button
              type="button"
              onClick={onOpenAuthModal}
              className="inline-flex min-h-[42px] items-center gap-2 border border-[var(--border)] bg-[var(--secondary-surface)] px-4 text-[10px] font-black uppercase tracking-[0.1em] text-white transition hover:border-[var(--accent)]/45"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent)]" /> Manage account
            </button>
          </div>
        )}
      </section>

      <section className="border border-[var(--border)] bg-[var(--primary-bg)]">
        <div className="flex items-center gap-3 border-b border-[var(--border)] px-4 py-4 sm:px-5">
          <div className="grid h-9 w-9 place-items-center border border-[var(--border)] bg-[var(--secondary-surface)] text-[var(--accent)]">
            <Trophy className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-black text-white">League access</h2>
            <p className="text-xs text-[var(--text-muted)]">Your current AuctionVerse league context</p>
          </div>
        </div>

        <div className="grid gap-0 sm:grid-cols-3">
          <div className="border-b border-[var(--border)] p-4 sm:border-b-0 sm:border-r sm:p-5">
            <span className="text-[10px] font-black uppercase tracking-[0.12em] text-[var(--text-muted)]">Joined leagues</span>
            <div className="mt-1 text-xl font-black text-white">{leagues.length}</div>
          </div>
          <div className="border-b border-[var(--border)] p-4 sm:border-b-0 sm:border-r sm:p-5">
            <span className="text-[10px] font-black uppercase tracking-[0.12em] text-[var(--text-muted)]">Active league</span>
            <div className="mt-1 truncate text-sm font-extrabold text-white">{activeLeague?.name || 'None selected'}</div>
          </div>
          <div className="p-4 sm:p-5">
            <span className="text-[10px] font-black uppercase tracking-[0.12em] text-[var(--text-muted)]">Role</span>
            <div className="mt-1 text-sm font-extrabold text-white">{isCommissioner ? 'Commissioner' : activeLeague ? 'Manager' : '—'}</div>
          </div>
        </div>
      </section>

      {isCommissioner && activeLeague && (
        <section className="border border-[var(--border)] bg-[var(--primary-bg)]">
          <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div className="flex items-start gap-3">
              <div className="grid h-9 w-9 shrink-0 place-items-center border border-[var(--accent)]/30 bg-[var(--accent)]/5 text-[var(--accent)]">
                <Crown className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-black text-white">League administration</h2>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                  Commissioner controls for {activeLeague.name}. This is intentionally kept out of the main navigation.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCurrentTab('league-settings')}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 border border-[var(--accent)] bg-[var(--accent)] px-4 text-[10px] font-black uppercase tracking-[0.1em] text-[#080a08]"
            >
              Manage league <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </section>
      )}

      <div className="flex items-start gap-2 border border-[var(--border)] bg-[var(--main-surface)] p-4 text-xs leading-relaxed text-[var(--text-muted)]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
        <span>Sport rules, scoring rules and league-specific controls remain inside their relevant league flows instead of cluttering global Settings.</span>
      </div>
    </div>
  );
};
