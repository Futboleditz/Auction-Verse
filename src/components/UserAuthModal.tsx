import React, { useState } from 'react';
import { LogIn, LogOut, Check, ShieldCheck, Sparkles, AlertCircle, RefreshCw, X, Edit2, Mail, ExternalLink } from 'lucide-react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import { Profile, signInWithGoogle, signInWithEmail, signUpWithEmail, signOut, updateUsername, supabase } from '../lib/supabase';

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
  const [isGoogleNotEnabled, setIsGoogleNotEnabled] = useState(false);
  const [isEmailUnconfirmed, setIsEmailUnconfirmed] = useState(false);

  const [authMode, setAuthMode] = useState<'google' | 'email'>('google');
  const [emailMode, setEmailMode] = useState<'login' | 'signup'>('login');
  
  // Email form state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');

  const [isEditingUsername, setIsEditingUsername] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [saveSuccess, setSaveSuccess] = useState(false);

  if (!isOpen) return null;

  const parseAuthError = (err: any) => {
    console.error('Auth Error:', err);
    const msg = err.message || '';
    if (msg.toLowerCase().includes('email not confirmed')) {
      setIsEmailUnconfirmed(true);
      setErrorMsg('Email address not confirmed. Supabase requires email verification by default before issuing a session.');
    } else if (msg.toLowerCase().includes('invalid api key') || err.error === 'invalid_api_key' || err.code === 400) {
      setErrorMsg('Authentication failed due to configuration. Please verify application environment variables.');
    } else if (msg.includes('provider is not enabled') || err.error_code === 'validation_failed') {
      setIsGoogleNotEnabled(true);
      setErrorMsg('Google authentication provider is not enabled in your Supabase Project Dashboard yet.');
    } else {
      setErrorMsg(msg || 'Authentication failed. Please check your credentials.');
    }
  };

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setErrorMsg(null);
    setIsGoogleNotEnabled(false);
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
    setIsEmailUnconfirmed(false);
    try {
      if (emailMode === 'signup') {
        const result = await signUpWithEmail(email, password, fullName);
        console.log('[AuthModal] signUpWithEmail result:', result);
        const currentSession = result.session || (await supabase.auth.getSession()).data?.session;
        if (currentSession) {
          setSaveSuccess(true);
          setTimeout(() => {
            setSaveSuccess(false);
            onClose();
          }, 1000);
        } else {
          setIsEmailUnconfirmed(true);
          setErrorMsg('Account created successfully! If automatic sign-in was restricted, please check your credentials or email configuration.');
        }
      } else {
        const result = await signInWithEmail(email, password);
        console.log('[AuthModal] signInWithEmail result:', result);
        const currentSession = result.session || (await supabase.auth.getSession()).data?.session;
        if (currentSession) {
          setSaveSuccess(true);
          setTimeout(() => {
            setSaveSuccess(false);
            onClose();
          }, 1000);
        } else {
          setIsEmailUnconfirmed(true);
          setErrorMsg('Sign-in completed but no active session token was issued. Please check your credentials.');
        }
      }
    } catch (err: any) {
      console.error('[AuthModal] Auth error:', err);
      parseAuthError(err);
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    setLoading(true);
    try {
      await signOut();
      onClose();
    } catch (err: any) {
      console.error('Sign-Out Error:', err);
      setErrorMsg(err.message || 'Failed to sign out.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newUsername.trim()) return;

    const formatted = newUsername.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (formatted.length < 3) {
      setErrorMsg('Username must be at least 3 characters long (letters, numbers, underscores).');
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
    } catch (err: any) {
      console.error('Update Username Error:', err);
      setErrorMsg(err.message || 'Failed to update username. It might already be taken.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4 animate-in fade-in duration-200">
      <div className="relative w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl shadow-amber-500/5">
        <div className="absolute top-4 right-4 flex items-center gap-1">
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-800 transition-colors"
            aria-label="Close auth modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Header */}
        <div className="flex items-center gap-3 mb-4">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-amber-500 to-emerald-500 p-0.5">
            <div className="w-full h-full bg-slate-950 rounded-[10px] flex items-center justify-center">
              <ShieldCheck className="w-6 h-6 text-amber-400" />
            </div>
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-100">Supabase Auth & Profile</h2>
            <p className="text-xs text-slate-400">Auction Verse Account Identity</p>
          </div>
        </div>

        {errorMsg && (
          <div className="mb-4 p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-300 text-xs flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-400 mt-0.5" />
            <div className="space-y-2 w-full">
              <span className="font-semibold block">{errorMsg}</span>

              {isEmailUnconfirmed && (
                <div className="text-[11px] text-slate-300 space-y-2 mt-2 bg-slate-950/80 p-3 rounded-xl border border-amber-500/30">
                  <p className="font-bold text-amber-400 flex items-center gap-1">
                    <Mail className="w-3.5 h-3.5 text-amber-400" />
                    How to fix "Email Not Confirmed" / No Session:
                  </p>
                  <p className="text-slate-300 leading-relaxed text-[11px]">
                    By default, Supabase requires users to click an email confirmation link before issuing a session. To enable instant login without email verification:
                  </p>
                  <ol className="list-decimal pl-4 space-y-1 text-slate-300 text-[11px]">
                    <li>Open your Supabase Project Dashboard</li>
                    <li>Go to <strong>Authentication</strong> &rarr; <strong>Providers</strong> &rarr; <strong>Email</strong></li>
                    <li>Turn OFF <strong>"Confirm email"</strong> and click <strong>Save</strong></li>
                  </ol>
                  <a
                    href="https://supabase.com/dashboard/project/ikivpztvhxwrbxzjqada/auth/providers"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-amber-400 hover:text-amber-300 font-semibold underline mt-1"
                  >
                    <span>Open Supabase Auth Providers Settings</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}

              {isGoogleNotEnabled && (
                <div className="text-[11px] text-slate-300 space-y-1.5 mt-2 bg-slate-950/60 p-2.5 rounded-lg border border-red-500/20">
                  <p className="font-bold text-amber-400">How to enable Google in Supabase:</p>
                  <ol className="list-decimal pl-4 space-y-1 text-slate-300">
                    <li>Open your Supabase Dashboard</li>
                    <li>Go to <strong>Authentication</strong> &rarr; <strong>Providers</strong></li>
                    <li>Select <strong>Google</strong> and toggle it <strong>Enabled</strong></li>
                    <li>Paste your Google OAuth Client ID & Secret</li>
                  </ol>
                  <a
                    href="https://supabase.com/dashboard/project/ikivpztvhxwrbxzjqada.supabase.co/auth/providers"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-amber-400 hover:text-amber-300 font-semibold underline mt-1"
                  >
                    <span>Open Supabase Auth Providers</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}
            </div>
          </div>
        )}

        {saveSuccess && (
          <div className="mb-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>Success! Operation completed.</span>
          </div>
        )}

        {user ? (
          /* Logged In View */
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
              <div className="flex items-center gap-3">
                {user.user_metadata?.avatar_url ? (
                  <img
                    src={user.user_metadata.avatar_url}
                    alt={user.user_metadata?.full_name || 'User'}
                    className="w-12 h-12 rounded-full ring-2 ring-emerald-500/30 object-cover"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-slate-800 flex items-center justify-center text-amber-400 font-bold text-lg">
                    {(profile?.username || user.email || 'U')[0].toUpperCase()}
                  </div>
                )}

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-400">Active Profile</span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                      Authenticated
                    </span>
                  </div>
                  <h3 className="font-bold text-sm text-slate-100 truncate">
                    {profile?.username || 'user_' + user.id.slice(0, 8)}
                  </h3>
                  <p className="text-xs text-slate-400 truncate">{user.email}</p>
                </div>
              </div>

              {/* Username Edit Row */}
              <div className="pt-2 border-t border-slate-800/80">
                {!isEditingUsername ? (
                  <div className="flex items-center justify-between text-xs">
                    <div>
                      <span className="text-slate-400 block text-[10px]">Database Username (public.profiles)</span>
                      <span className="font-mono font-semibold text-amber-300">
                        @{profile?.username || 'user_' + user.id.slice(0, 8)}
                      </span>
                    </div>
                    <button
                      onClick={() => {
                        setNewUsername(profile?.username || '');
                        setIsEditingUsername(true);
                      }}
                      className="flex items-center gap-1 text-xs text-amber-400 hover:text-amber-300 px-2 py-1 rounded bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 transition-all"
                    >
                      <Edit2 className="w-3 h-3" />
                      <span>Edit Username</span>
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSaveUsername} className="space-y-2">
                    <label className="text-[10px] text-slate-300 font-semibold block">
                      Choose New Unique Username
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newUsername}
                        onChange={(e) => setNewUsername(e.target.value)}
                        placeholder="e.g. auction_master"
                        className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-500 font-mono"
                        required
                        disabled={loading}
                      />
                      <button
                        type="submit"
                        disabled={loading}
                        className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded-lg transition-colors flex items-center gap-1"
                      >
                        {loading ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                        <span>Save</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsEditingUsername(false)}
                        className="px-2 py-1.5 text-slate-400 hover:text-slate-200 text-xs"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>

            {/* Details Grid */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800">
                <span className="text-slate-400 text-[10px] block">Auth Method</span>
                <span className="font-semibold text-slate-200 flex items-center gap-1 mt-0.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  {user.app_metadata.provider || 'Supabase Auth'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800">
                <span className="text-slate-400 text-[10px] block">Profile Table</span>
                <span className="font-semibold text-emerald-400 flex items-center gap-1 mt-0.5">
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  public.profiles
                </span>
              </div>
            </div>

            {/* Logout Button */}
            <button
              onClick={handleSignOut}
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-slate-800 hover:bg-red-500/20 text-slate-200 hover:text-red-300 border border-slate-700 hover:border-red-500/30 font-semibold rounded-xl text-xs transition-all"
            >
              {loading ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <LogOut className="w-4 h-4 text-red-400" />
              )}
              <span>Sign Out of Supabase</span>
            </button>
          </div>
        ) : (
          /* Logged Out / Sign In View */
          <div className="space-y-4">
            {/* Auth Mode Tabs */}
            <div className="flex rounded-xl bg-slate-950 p-1 border border-slate-800 text-xs font-semibold">
              <button
                onClick={() => setAuthMode('google')}
                className={`flex-1 py-1.5 rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                  authMode === 'google'
                    ? 'bg-amber-500 text-slate-950 shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Google OAuth</span>
              </button>
              <button
                onClick={() => setAuthMode('email')}
                className={`flex-1 py-1.5 rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                  authMode === 'email'
                    ? 'bg-amber-500 text-slate-950 shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Email & Password</span>
              </button>
            </div>

            {authMode === 'google' ? (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-center space-y-2">
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Sign in with Google to sync your commissioner privileges, private fantasy leagues, teams, and live auction bids with your Supabase profile.
                  </p>
                </div>

                <button
                  onClick={handleGoogleSignIn}
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-3 py-3 px-4 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs shadow-lg shadow-amber-500/20 transition-all"
                >
                  {loading ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <svg className="w-4 h-4" viewBox="0 0 24 24">
                      <path
                        fill="currentColor"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="currentColor"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="currentColor"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                      />
                      <path
                        fill="currentColor"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                      />
                    </svg>
                  )}
                  <span>Continue with Google</span>
                </button>
              </div>
            ) : (
              <form onSubmit={handleEmailAuth} className="space-y-3">
                <div className="grid grid-cols-2 gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setEmailMode('login')}
                    className={`py-1 rounded font-semibold transition-colors ${
                      emailMode === 'login'
                        ? 'bg-slate-800 text-slate-100 border border-slate-700'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => setEmailMode('signup')}
                    className={`py-1 rounded font-semibold transition-colors ${
                      emailMode === 'signup'
                        ? 'bg-emerald-500 text-slate-950 font-bold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Create Account
                  </button>
                </div>

                {emailMode === 'signup' && (
                  <div>
                    <label className="text-[10px] text-slate-300 font-semibold block mb-1">Full Name</label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Alex Mercer"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-500"
                      required
                    />
                  </div>
                )}
                <div>
                  <label className="text-[10px] text-slate-300 font-semibold block mb-1">Email Address</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="manager@auctionverse.com"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-500"
                    required
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-300 font-semibold block mb-1">Password</label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-500"
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-xl text-xs shadow-lg shadow-emerald-500/20 transition-all mt-2"
                >
                  {loading ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <LogIn className="w-4 h-4" />
                  )}
                  <span>{emailMode === 'login' ? 'Sign In' : 'Create Account'}</span>
                </button>

                <div className="text-center pt-2">
                  <button
                    type="button"
                    onClick={() => setEmailMode(emailMode === 'login' ? 'signup' : 'login')}
                    className="text-xs text-amber-400 hover:underline"
                  >
                    {emailMode === 'login'
                      ? "Don't have an account? Sign Up"
                      : 'Already have an account? Sign In'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

