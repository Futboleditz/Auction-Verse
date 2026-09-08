import React, { useState } from 'react';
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
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import { League } from '../types';
import { Profile, deleteCurrentAccount } from '../lib/supabase';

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
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteText, setDeleteText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const isCommissioner = Boolean(
    user && activeLeague?.commissionerId && activeLeague.commissionerId === user.id
  );

  const username = profile?.username || (user ? `user_${user.id.slice(0, 6)}` : 'Guest');

  const handleDeleteAccount = async () => {
    if (!user || deleteText.trim() !== 'DELETE') return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteCurrentAccount();
      window.location.assign('/');
    } catch {
      setDeleteError('Account deletion could not be completed. Nothing was hidden from you; please try again later.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1150px] space-y-8">
      <div className="av-page-header">
        <div className="flex items-center gap-2 text-[11px] font-bold normal-case tracking-normal text-[var(--accent)]">
          <Settings className="h-4 w-4" />
          Settings
        </div>
        <h1 className="mt-2 text-white av-page-title">Account & preferences</h1>
        <p className="mt-2 max-w-2xl text-[var(--text-secondary)] text-[13px] leading-6">
          Manage your AuctionVerse account and view your current league access. League administration stays separate and only appears for commissioners.
        </p>
      </div>

      <section className="av-panel">
        <div className="flex items-center gap-3 border-b border-[var(--border)] px-4 py-4 sm:px-5">
          <div className="grid h-9 w-9 place-items-center border border-[var(--border)] bg-[var(--secondary-surface)] text-[var(--accent)]">
            <User className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-white av-card-title">Your account</h2>
            <p className="text-[var(--text-muted)] text-[13px] leading-6">Profile, username and sign-in details</p>
          </div>
        </div>

        {user ? (
          <div className="grid gap-0 sm:grid-cols-2">
            <div className="border-b border-[var(--border)] p-4 sm:border-b-0 sm:border-r sm:p-5">
              <span className="text-[11px] font-bold normal-case tracking-normal text-[var(--text-muted)]">Username</span>
              <div className="mt-1 text-sm font-bold text-white">@{username}</div>
            </div>
            <div className="p-4 sm:p-5">
              <span className="text-[11px] font-bold normal-case tracking-normal text-[var(--text-muted)]">Email</span>
              <div className="mt-1 flex items-center gap-2 text-sm font-semibold text-white">
                <Mail className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                <span className="truncate">{user.email || 'No email available'}</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div>
              <div className="text-sm font-bold text-white">You are browsing as a guest</div>
              <p className="mt-1 text-[var(--text-muted)] text-[13px] leading-6">Sign in to manage your profile and join leagues.</p>
            </div>
            <button
              type="button"
              onClick={onOpenAuthModal}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 border border-[var(--accent)] bg-[var(--accent)] px-4 text-[11px] normal-case tracking-normal transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c] text-[#06253c] font-black hover:bg-[#36dcaa]"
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
              className="inline-flex min-h-[42px] items-center gap-2 border border-[var(--border)] bg-[var(--secondary-surface)] px-4 text-[11px] font-bold normal-case tracking-normal text-white transition hover:border-[var(--accent)]/45 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent)]" /> Manage account
            </button>
          </div>
        )}
      </section>

      <section className="av-panel">
        <div className="flex items-center gap-3 border-b border-[var(--border)] px-4 py-4 sm:px-5">
          <div className="grid h-9 w-9 place-items-center border border-[var(--border)] bg-[var(--secondary-surface)] text-[var(--accent)]">
            <Trophy className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-white av-card-title">League access</h2>
            <p className="text-[var(--text-muted)] text-[13px] leading-6">Your current AuctionVerse league context</p>
          </div>
        </div>

        <div className="grid gap-0 sm:grid-cols-3">
          <div className="border-b border-[var(--border)] p-4 sm:border-b-0 sm:border-r sm:p-5">
            <span className="text-[11px] font-bold normal-case tracking-normal text-[var(--text-muted)]">Joined leagues</span>
            <div className="mt-1 text-xl font-bold text-white">{leagues.length}</div>
          </div>
          <div className="border-b border-[var(--border)] p-4 sm:border-b-0 sm:border-r sm:p-5">
            <span className="text-[11px] font-bold normal-case tracking-normal text-[var(--text-muted)]">Active league</span>
            <div className="mt-1 truncate text-sm font-bold text-white">{activeLeague?.name || 'None selected'}</div>
          </div>
          <div className="p-4 sm:p-5">
            <span className="text-[11px] font-bold normal-case tracking-normal text-[var(--text-muted)]">Role</span>
            <div className="mt-1 text-sm font-bold text-white">{isCommissioner ? 'Commissioner' : activeLeague ? 'Manager' : '—'}</div>
          </div>
        </div>
      </section>

      {isCommissioner && activeLeague && (
        <section className="av-panel">
          <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div className="flex items-start gap-3">
              <div className="grid h-9 w-9 shrink-0 place-items-center border border-[var(--accent)]/30 bg-[var(--accent)]/5 text-[var(--accent)]">
                <Crown className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-white av-card-title">League administration</h2>
                <p className="mt-1 text-[var(--text-muted)] text-[13px] leading-6">
                  Commissioner controls for {activeLeague.name}. This is intentionally kept out of the main navigation.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCurrentTab('league-settings')}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 border border-[var(--accent)] bg-[var(--accent)] px-4 text-[11px] normal-case tracking-normal transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c] text-[#06253c] font-black hover:bg-[#36dcaa]"
            >
              Manage league <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </section>
      )}

      {user && (
        <section className="border border-red-500/25 bg-red-500/[0.035]">
          <div className="flex items-start gap-3 border-b border-red-500/20 p-4 sm:p-5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
            <div>
              <h2 className="text-white av-card-title">Delete account & personal data</h2>
              <p className="mt-1 max-w-2xl text-[var(--text-muted)] text-[13px] leading-6">
                This permanently removes your Supabase login and anonymizes your AuctionVerse profile and team identity. Historical match, auction, trade and league records remain non-personal so existing competitions are not corrupted.
              </p>
            </div>
          </div>
          <div className="p-4 sm:p-5">
            {!showDeleteConfirm ? (
              <button
                type="button"
                onClick={() => { setShowDeleteConfirm(true); setDeleteError(null); }}
                className="inline-flex min-h-[42px] items-center gap-2 border border-red-500/40 bg-red-500/10 px-4 text-[11px] font-bold normal-case tracking-normal text-red-200 hover:bg-red-500/15 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete my account
              </button>
            ) : (
              <div className="max-w-xl space-y-3">
                <p className="text-red-100 text-[13px] leading-6">Type <strong>DELETE</strong> to confirm. This action cannot be undone.</p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    value={deleteText}
                    onChange={(e) => setDeleteText(e.target.value)}
                    autoComplete="off"
                    className="min-h-[42px] flex-1 border border-red-500/30 bg-[#071a3a] px-3 text-sm font-bold text-white outline-none focus:border-red-400 focus:border-[#29d39c]"
                    placeholder="DELETE"
                  />
                  <button
                    type="button"
                    disabled={deleting || deleteText.trim() !== 'DELETE'}
                    onClick={handleDeleteAccount}
                    className="min-h-[42px] border border-red-500 bg-red-500 px-4 text-[11px] font-bold normal-case tracking-normal text-white disabled:cursor-not-allowed disabled:opacity-40 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"
                  >
                    {deleting ? 'Deleting…' : 'Delete permanently'}
                  </button>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => { setShowDeleteConfirm(false); setDeleteText(''); setDeleteError(null); }}
                    className="min-h-[42px] border border-[var(--border)] px-4 text-[11px] font-bold normal-case tracking-normal text-[var(--text-secondary)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"
                  >
                    Cancel
                  </button>
                </div>
                {deleteError && <p className="font-semibold text-red-300 text-[13px] leading-6">{deleteError}</p>}
              </div>
            )}
          </div>
        </section>
      )}

      <div className="flex items-start gap-2 border border-[var(--border)] bg-[var(--main-surface)] p-4 text-xs leading-relaxed text-[var(--text-muted)] shadow-[0_18px_35px_rgba(0,0,0,.22)]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
        <span>Sport rules, scoring rules and league-specific controls remain inside their relevant league flows instead of cluttering global Settings.</span>
      </div>
    </div>
  );
};
