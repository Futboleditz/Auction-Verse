import React, { useEffect, useState } from 'react';
import { supabase, updatePassword } from '../lib/supabase';

export const AuthLifecycleController: React.FC = () => {
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [sessionNotice, setSessionNotice] = useState(false);
  const [hadSession, setHadSession] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setHadSession(Boolean(data.session)));

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setRecoveryOpen(true);
        setError(null);
        setSuccess(null);
      }

      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        setHadSession(Boolean(session));
        setSessionNotice(false);
      }

      if (event === 'SIGNED_OUT') {
        if (hadSession) {
          setSessionNotice(true);
          window.setTimeout(() => setSessionNotice(false), 5000);
        }
        setHadSession(false);
      }
    });

    return () => subscription.unsubscribe();
  }, [hadSession]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    if (password.length < 8) {
      setError('Use at least 8 characters for the new password.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      await updatePassword(password);
      setPassword('');
      setConfirmPassword('');
      setSuccess('Password updated successfully.');
      window.setTimeout(() => {
        setRecoveryOpen(false);
        setSuccess(null);
      }, 1200);
    } catch {
      setError('The password could not be updated. Request a new recovery link and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {sessionNotice && (
        <div className="fixed right-3 top-3 z-[110] max-w-sm border border-amber-500/30 bg-[#1b160b] px-4 py-3 text-xs font-semibold text-amber-100 shadow-2xl" role="status">
          Your session has ended or expired. Sign in again before making account or league changes.
        </div>
      )}

      {recoveryOpen && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-[#03122f]/85 p-4 backdrop-blur-md" role="dialog" aria-modal="true" aria-labelledby="reset-password-title">
          <form onSubmit={submit} className="w-full max-w-md border border-[#17305e] bg-[#03122f] p-6 shadow-2xl">
            <div className="text-[11px] font-bold normal-case tracking-normal text-[#29d39c]">Account recovery</div>
            <h2 id="reset-password-title" className="mt-2 text-white av-card-title">Reset password</h2>
            <p className="mt-2 text-[#a8b4ca] text-[13px] leading-6">Your recovery link was accepted. Choose a new password for this AuctionVerse account.</p>

            {error && <div className="mt-4 border border-red-500/25 bg-red-500/10 p-3 text-xs font-semibold text-red-200">{error}</div>}
            {success && <div className="mt-4 border border-emerald-500/25 bg-emerald-500/10 p-3 text-xs font-semibold text-emerald-200">{success}</div>}

            <label className="mt-5 block text-[11px] font-bold normal-case tracking-normal text-[#a8b4ca]">New password</label>
            <input type="password" autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1 w-full border border-[#17305e] bg-[#03122f] px-3 py-2.5 text-sm text-white outline-none focus:border-[#29d39c]" required />

            <label className="mt-4 block text-[11px] font-bold normal-case tracking-normal text-[#a8b4ca]">Confirm password</label>
            <input type="password" autoComplete="new-password" minLength={8} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="mt-1 w-full border border-[#17305e] bg-[#03122f] px-3 py-2.5 text-sm text-white outline-none focus:border-[#29d39c]" required />

            <div className="mt-5 flex gap-2">
              <button type="submit" disabled={busy} className="min-h-[42px] flex-1 bg-[#29d39c] px-4 text-xs normal-case tracking-normal disabled:opacity-60 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c] text-[#06253c] font-black hover:bg-[#36dcaa]">{busy ? 'Updating…' : 'Update password'}</button>
              <button type="button" onClick={() => setRecoveryOpen(false)} disabled={busy} className="min-h-[42px] border border-[#17305e] px-4 text-xs font-bold text-[#a8b4ca] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">Cancel</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
};
