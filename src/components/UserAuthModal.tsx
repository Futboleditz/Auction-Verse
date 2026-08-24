import React, { useState } from 'react';
import { LogIn, LogOut, Check, ShieldCheck, Sparkles, AlertCircle, RefreshCw, X, Edit2, Mail } from 'lucide-react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import {
  Profile,
  signInWithGoogle,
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
  const [authMode, setAuthMode] = useState<'google' | 'email'>('google');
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
    } else if (msg.toLowerCase().includes('provider is not enabled')) {
      setErrorMsg('Google sign-in is temporarily unavailable. You can use email sign-in instead.');
    } else if (msg.toLowerCase().includes('invalid login credentials')) {
      setErrorMsg('Invalid email or password.');
    } else {
      setErrorMsg('Authentication failed. Please try again.');
    }
  };

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setErrorMsg(null);
    setInfoMsg(null);
    setIsEmailUnconfirmed(false);
    try {
      await signInWithGoogle();
    } catch (err: any) {
      parseAuthError(err);
    } finally {
      setLoading(false);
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
      // Keep the response non-enumerating: do not reveal whether the address exists.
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md">
      <div className="relative w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-200"
          aria-label="Close auth modal"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mb-4 flex items-center gap-3">
          <div className="grid h-12 w-12 place-items-center rounded-xl border border-amber-500/25 bg-slate-950">
            <ShieldCheck className="h-6 w-6 text-amber-400" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-100">AuctionVerse Account</h2>
            <p className="text-xs text-slate-400">Secure sign-in powered by Supabase Auth</p>
          </div>
        </div>

        {errorMsg && (
          <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-red-500/20 bg-red-500/10 p-3.5 text-xs text-red-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <div>
              <span className="block font-semibold">{errorMsg}</span>
              {isEmailUnconfirmed && <p className="mt-1 text-[11px] text-slate-300">Email verification protects accounts from sign-ups using someone else's address.</p>}
            </div>
          </div>
        )}

        {infoMsg && <div className="mb-4 rounded-xl border border-sky-500/20 bg-sky-500/10 p-3 text-xs font-semibold text-sky-200">{infoMsg}</div>}
        {saveSuccess && <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-xs text-emerald-300"><Check className="h-4 w-4" />Success.</div>}

        {user ? (
          <div className="space-y-4">
            <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950 p-4">
              <div className="flex items-center gap-3">
                {user.user_metadata?.avatar_url ? (
                  <img
                    src={user.user_metadata.avatar_url}
                    referrerPolicy="no-referrer"
                    alt="Account avatar"
                    className="h-12 w-12 rounded-full object-cover ring-2 ring-emerald-500/30"
                  />
                ) : (
                  <div className="grid h-12 w-12 place-items-center rounded-full bg-slate-800 text-lg font-bold text-amber-400">
                    {(profile?.username || 'U')[0].toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <span className="text-[10px] text-slate-400">Authenticated account</span>
                  <h3 className="truncate text-sm font-bold text-slate-100">@{profile?.username || `user_${user.id.slice(0, 8)}`}</h3>
                  <p className="truncate text-xs text-slate-400">{user.email}</p>
                </div>
              </div>

              <div className="border-t border-slate-800/80 pt-3">
                {!isEditingUsername ? (
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <div><span className="block text-[10px] text-slate-400">Public username</span><span className="font-mono font-semibold text-amber-300">@{profile?.username || `user_${user.id.slice(0, 8)}`}</span></div>
                    <button onClick={() => { setNewUsername(profile?.username || ''); setIsEditingUsername(true); }} className="flex items-center gap-1 rounded border border-amber-500/20 bg-amber-500/10 px-2 py-1 text-xs text-amber-300"><Edit2 className="h-3 w-3" />Edit</button>
                  </div>
                ) : (
                  <form onSubmit={handleSaveUsername} className="space-y-2">
                    <label className="block text-[10px] font-semibold text-slate-300">New username</label>
                    <div className="flex items-center gap-2">
                      <input type="text" value={newUsername} onChange={(e) => setNewUsername(e.target.value)} maxLength={30} autoComplete="off" className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 font-mono text-xs text-slate-100 outline-none focus:border-amber-500" required disabled={loading} />
                      <button type="submit" disabled={loading} className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950">Save</button>
                      <button type="button" onClick={() => setIsEditingUsername(false)} className="px-2 py-1.5 text-xs text-slate-400">Cancel</button>
                    </div>
                  </form>
                )}
              </div>
            </div>

            <button onClick={handleSignOut} disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-red-500/30 hover:bg-red-500/20 hover:text-red-300">
              {loading ? <RefreshCw className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4 text-red-400" />}
              Sign Out
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex rounded-xl border border-slate-800 bg-slate-950 p-1 text-xs font-semibold">
              <button onClick={() => setAuthMode('google')} className={`flex-1 rounded-lg py-1.5 ${authMode === 'google' ? 'bg-amber-500 text-slate-950' : 'text-slate-400'}`}><Sparkles className="mr-1 inline h-3.5 w-3.5" />Google</button>
              <button onClick={() => setAuthMode('email')} className={`flex-1 rounded-lg py-1.5 ${authMode === 'email' ? 'bg-amber-500 text-slate-950' : 'text-slate-400'}`}><Mail className="mr-1 inline h-3.5 w-3.5" />Email</button>
            </div>

            {authMode === 'google' ? (
              <button onClick={handleGoogleSignIn} disabled={loading} className="flex w-full items-center justify-center gap-3 rounded-xl bg-amber-500 px-4 py-3 text-xs font-bold text-slate-950 transition hover:bg-amber-400">
                {loading ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                Continue with Google
              </button>
            ) : (
              <form onSubmit={handleEmailAuth} className="space-y-3">
                <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-800 bg-slate-950 p-1 text-[11px]">
                  <button type="button" onClick={() => setEmailMode('login')} className={`rounded py-1 font-semibold ${emailMode === 'login' ? 'bg-slate-800 text-slate-100' : 'text-slate-400'}`}>Sign In</button>
                  <button type="button" onClick={() => setEmailMode('signup')} className={`rounded py-1 font-semibold ${emailMode === 'signup' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400'}`}>Create Account</button>
                </div>

                {emailMode === 'signup' && (
                  <div><label className="mb-1 block text-[10px] font-semibold text-slate-300">Full Name</label><input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={80} autoComplete="name" className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-100 outline-none focus:border-amber-500" required /></div>
                )}
                <div><label className="mb-1 block text-[10px] font-semibold text-slate-300">Email Address</label><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-100 outline-none focus:border-amber-500" required /></div>
                <div><label className="mb-1 block text-[10px] font-semibold text-slate-300">Password</label><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} autoComplete={emailMode === 'signup' ? 'new-password' : 'current-password'} className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-100 outline-none focus:border-amber-500" required /></div>

                <button type="submit" disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-xs font-bold text-slate-950 transition hover:bg-emerald-400">
                  {loading ? <RefreshCw className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
                  {emailMode === 'login' ? 'Sign In' : 'Create Account'}
                </button>

                {emailMode === 'login' && <button type="button" disabled={loading} onClick={handlePasswordReset} className="w-full text-center text-xs text-amber-400 hover:underline">Forgot password?</button>}
                <button type="button" onClick={() => setEmailMode(emailMode === 'login' ? 'signup' : 'login')} className="w-full text-center text-xs text-slate-400 hover:text-slate-200">
                  {emailMode === 'login' ? "Don't have an account? Sign Up" : 'Already have an account? Sign In'}
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
