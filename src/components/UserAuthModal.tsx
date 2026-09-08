import React, { useState } from 'react';
import { LogIn, LogOut, Check, ShieldCheck, AlertCircle, RefreshCw, X, Edit2, Repeat2 } from 'lucide-react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import {
  Profile,
  signInWithEmail,
  signUpWithEmail,
  signOut,
  updateUsername,
  sendPasswordResetEmail,
  supabase,
} from '../lib/supabase';

interface UserAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: SupabaseUser | null;
  profile: Profile | null;
  onProfileUpdated: (updatedProfile: Profile) => void;
}

export const UserAuthModal: React.FC<UserAuthModalProps> = ({
  isOpen,
  onClose,
  user,
  profile,
  onProfileUpdated,
}) => {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [isEmailUnconfirmed, setIsEmailUnconfirmed] = useState(false);
  const [emailMode, setEmailMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [isEditingUsername, setIsEditingUsername] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [saveSuccess, setSaveSuccess] = useState(false);

  if (!isOpen) return null;

  const parseAuthError = (err: any) => {
    const msg = String(err?.message || '');
    if (msg.toLowerCase().includes('email not confirmed')) {
      setIsEmailUnconfirmed(true);
      setErrorMsg('Email address not confirmed. Check your inbox and complete the verification link before signing in.');
    } else if (msg.toLowerCase().includes('invalid api key') || err?.error === 'invalid_api_key') {
      setErrorMsg('Authentication is temporarily unavailable because the application configuration is incomplete.');
    } else if (msg.toLowerCase().includes('invalid login credentials')) {
      setErrorMsg('Invalid email or password.');
    } else {
      setErrorMsg('Authentication failed. Please try again.');
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return;

    setLoading(true);
    setErrorMsg(null);
    setInfoMsg(null);
    setIsEmailUnconfirmed(false);
    try {
      const result = emailMode === 'signup'
        ? await signUpWithEmail(email, password, fullName)
        : await signInWithEmail(email, password);

      const currentSession = result.session || (await supabase.auth.getSession()).data?.session;
      if (currentSession) {
        setSaveSuccess(true);
        setPassword('');
        setTimeout(() => {
          setSaveSuccess(false);
          onClose();
        }, 900);
      } else if (emailMode === 'signup') {
        setIsEmailUnconfirmed(true);
        setInfoMsg('Account created. Check your email for the verification link before signing in.');
        setPassword('');
      } else {
        setErrorMsg('Sign-in completed without an active session. Please try again.');
      }
    } catch (err: any) {
      parseAuthError(err);
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async () => {
    const normalized = email.trim();
    if (!normalized) {
      setErrorMsg('Enter your email address first.');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      await sendPasswordResetEmail(normalized);
      setInfoMsg('If an account exists for that email, a password reset link has been sent.');
    } catch {
      setErrorMsg('Password reset could not be requested right now. Please try again later.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      await signOut();
      onClose();
    } catch {
      setErrorMsg('Failed to sign out. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSwitchAccount = async () => {
    setLoading(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      await signOut();
      setEmailMode('login');
      setEmail('');
      setPassword('');
      setFullName('');
      setIsEditingUsername(false);
      setInfoMsg('Signed out. Sign in with the account that manages the team you want to control.');
      // Keep the modal open. App.tsx receives SIGNED_OUT immediately from Supabase,
      // clears the old user, and then this same modal becomes the sign-in form.
    } catch {
      setErrorMsg('Could not switch accounts. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newUsername.trim()) return;

    const formatted = newUsername.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (formatted.length < 3 || formatted.length > 30) {
      setErrorMsg('Username must be 3-30 characters using only letters, numbers and underscores.');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const updated = await updateUsername(user.id, formatted);
      onProfileUpdated(updated);
      setIsEditingUsername(false);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch {
      setErrorMsg('Username could not be updated. It may already be in use or the change limit may apply.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#03122f]/80 p-4 backdrop-blur-md">
      <div className="relative w-full max-w-md rounded-none border border-[#17305e] bg-[#03122f] p-6 shadow-2xl">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 rounded-none p-1.5 text-[#a8b4ca] transition-colors hover:bg-[#071a3a] hover:text-[#f5f8ff] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"
          aria-label="Close auth modal"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mb-4 flex items-center gap-3">
          <div className="grid h-12 w-12 place-items-center rounded-none border border-[#29d39c]/25 bg-[#03122f]">
            <ShieldCheck className="h-6 w-6 text-[#29d39c]" />
          </div>
          <div>
            <h2 className="text-[#f5f8ff] av-card-title">AuctionVerse Account</h2>
            <p className="text-[#a8b4ca] text-[13px] leading-6">Secure sign-in powered by Supabase Auth</p>
          </div>
        </div>

        {errorMsg && (
          <div className="mb-4 flex items-start gap-2.5 rounded-none border border-red-500/20 bg-red-500/10 p-3.5 text-xs text-red-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <div>
              <span className="block font-semibold">{errorMsg}</span>
              {isEmailUnconfirmed && <p className="mt-1 text-[#a8b4ca] text-[13px] leading-6">Email verification protects accounts from sign-ups using someone else's address.</p>}
            </div>
          </div>
        )}

        {infoMsg && <div className="mb-4 rounded-none border border-sky-500/20 bg-sky-500/10 p-3 text-xs font-semibold text-sky-200">{infoMsg}</div>}
        {saveSuccess && <div className="mb-4 flex items-center gap-2 rounded-none border border-emerald-500/20 bg-emerald-500/10 p-3 text-xs text-emerald-300"><Check className="h-4 w-4" />Success.</div>}

        {user ? (
          <div className="space-y-4">
            <div className="space-y-3 rounded-none border border-[#17305e] bg-[#03122f] p-4">
              <div className="flex items-center gap-3">
                {user.user_metadata?.avatar_url ? (
                  <img
                    src={user.user_metadata.avatar_url}
                    referrerPolicy="no-referrer"
                    alt="Account avatar"
                    className="h-12 w-12 rounded-full object-cover ring-2 ring-emerald-500/30"
                  />
                ) : (
                  <div className="grid h-12 w-12 place-items-center rounded-full bg-[#071a3a] text-lg font-bold text-[#29d39c]">
                    {(profile?.username || 'U')[0].toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <span className="text-[11px] text-[#a8b4ca]">Authenticated account</span>
                  <h3 className="truncate text-[#f5f8ff] av-card-title">@{profile?.username || `user_${user.id.slice(0, 8)}`}</h3>
                  <p className="truncate text-[#a8b4ca] text-[13px] leading-6">{user.email}</p>
                </div>
              </div>

              <div className="border-t border-[#17305e]/80 pt-3">
                {!isEditingUsername ? (
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <div><span className="block text-[11px] text-[#a8b4ca]">Public username</span><span className="[font-family:var(--font-body)] tabular-nums font-semibold text-[#29d39c]">@{profile?.username || `user_${user.id.slice(0, 8)}`}</span></div>
                    <button onClick={() => { setNewUsername(profile?.username || ''); setIsEditingUsername(true); }} className="flex items-center gap-1 rounded-none border border-[#29d39c]/20 bg-[#29d39c]/10 px-2 py-1 text-xs text-[#29d39c] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"><Edit2 className="h-3 w-3" />Edit</button>
                  </div>
                ) : (
                  <form onSubmit={handleSaveUsername} className="space-y-2">
                    <label className="block text-[11px] font-semibold text-[#a8b4ca]">New username</label>
                    <div className="flex items-center gap-2">
                      <input type="text" value={newUsername} onChange={(e) => setNewUsername(e.target.value)} maxLength={30} autoComplete="off" className="min-w-0 flex-1 rounded-none border border-[#17305e] bg-[#03122f] px-3 py-1.5 [font-family:var(--font-body)] tabular-nums text-xs text-[#f5f8ff] outline-none focus:border-[#29d39c] focus:border-[#29d39c]" required disabled={loading} />
                      <button type="submit" disabled={loading} className="rounded-none bg-[#29d39c] px-3 py-1.5 text-xs font-semibold text-[#06253c] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">Save</button>
                      <button type="button" onClick={() => setIsEditingUsername(false)} className="px-2 py-1.5 text-xs text-[#a8b4ca] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">Cancel</button>
                    </div>
                  </form>
                )}
              </div>
            </div>

            <button onClick={handleSwitchAccount} disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-none border border-[#29d39c]/25 bg-[#29d39c]/10 px-4 py-2.5 text-xs font-semibold text-[#29d39c] transition hover:bg-[#29d39c]/20 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">
              {loading ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Repeat2 className="h-4 w-4" />}
              Switch Account
            </button>

            <button onClick={handleSignOut} disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-none border border-[#17305e] bg-[#071a3a] px-4 py-2.5 text-xs font-semibold text-[#f5f8ff] transition hover:border-red-500/30 hover:bg-red-500/20 hover:text-red-300 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">
              {loading ? <RefreshCw className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4 text-red-400" />}
              Sign Out
            </button>
          </div>
        ) : (
          <form onSubmit={handleEmailAuth} className="space-y-3">
            <div className="grid grid-cols-2 gap-1 rounded-none border border-[#17305e] bg-[#03122f] p-1 text-[11px]">
              <button type="button" onClick={() => setEmailMode('login')} className={`rounded-none py-1 font-semibold ${emailMode === 'login' ? 'bg-[#071a3a] text-[#f5f8ff]' : 'text-[#a8b4ca]'}`}>Sign In</button>
              <button type="button" onClick={() => setEmailMode('signup')} className={`rounded-none py-1 font-semibold ${emailMode === 'signup' ? 'bg-emerald-500 text-[#06253c]' : 'text-[#a8b4ca]'}`}>Create Account</button>
            </div>

            {emailMode === 'signup' && (
              <div><label className="mb-1 block text-[11px] font-semibold text-[#a8b4ca]">Full Name</label><input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={80} autoComplete="name" className="w-full rounded-none border border-[#17305e] bg-[#03122f] px-3 py-2 text-xs text-[#f5f8ff] outline-none focus:border-[#29d39c] focus:border-[#29d39c]" required /></div>
            )}
            <div><label className="mb-1 block text-[11px] font-semibold text-[#a8b4ca]">Email Address</label><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className="w-full rounded-none border border-[#17305e] bg-[#03122f] px-3 py-2 text-xs text-[#f5f8ff] outline-none focus:border-[#29d39c] focus:border-[#29d39c]" required /></div>
            <div><label className="mb-1 block text-[11px] font-semibold text-[#a8b4ca]">Password</label><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} autoComplete={emailMode === 'signup' ? 'new-password' : 'current-password'} className="w-full rounded-none border border-[#17305e] bg-[#03122f] px-3 py-2 text-xs text-[#f5f8ff] outline-none focus:border-[#29d39c] focus:border-[#29d39c]" required /></div>

            <button type="submit" disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-none bg-emerald-500 px-4 py-3 text-xs font-bold text-[#06253c] transition hover:bg-emerald-400 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">
              {loading ? <RefreshCw className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
              {emailMode === 'login' ? 'Sign In' : 'Create Account'}
            </button>

            {emailMode === 'login' && <button type="button" disabled={loading} onClick={handlePasswordReset} className="w-full text-center text-xs text-[#29d39c] hover:underline transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">Forgot password?</button>}
            <button type="button" onClick={() => setEmailMode(emailMode === 'login' ? 'signup' : 'login')} className="w-full text-center text-xs text-[#a8b4ca] hover:text-[#f5f8ff] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">
              {emailMode === 'login' ? "Don't have an account? Sign Up" : 'Already have an account? Sign In'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};