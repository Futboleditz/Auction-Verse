import React, { useState } from 'react';
import { AlertCircle, Check, Edit2, Eye, EyeOff, LogOut, RefreshCw, Repeat2, X } from 'lucide-react';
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

const LOGIN_IMAGE = 'https://www.figma.com/api/mcp/asset/980b2698-ac5c-481c-a7a2-08339b0788d8.png';
const SIGNUP_IMAGE = 'https://www.figma.com/api/mcp/asset/7e3b85c9-9747-4567-ba7b-7928dadfbd8e.png';
const LOGIN_LOGO = 'https://www.figma.com/api/mcp/asset/3dc2b216-a93c-40df-86ab-9abecc647f88.png';
const SIGNUP_LOGO = 'https://www.figma.com/api/mcp/asset/fe7bb234-12da-44ec-9801-ddcc8d45d9da.png';
const LOGIN_GLOW = 'https://www.figma.com/api/mcp/asset/aa0a4b69-8aab-4a55-840c-c7abdc56936d.svg';
const SIGNUP_GLOW = 'https://www.figma.com/api/mcp/asset/de1a7ae0-aa00-47b5-98eb-513e3526a1d6.svg';

const AuthBrand = ({ signup = false, onClick }: { signup?: boolean; onClick: () => void }) => (
  <button type="button" onClick={onClick} className="mx-auto flex w-[183px] flex-col items-center text-center">
    <span className="font-['Outfit'] text-[16px] font-semibold text-white">Welcome to</span>
    <img src={signup ? SIGNUP_LOGO : LOGIN_LOGO} alt="AuctionVerse" className="h-[48px] w-[183px] object-cover" />
  </button>
);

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
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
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
    if (emailMode === 'signup' && password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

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
        setConfirmPassword('');
        setTimeout(() => {
          setSaveSuccess(false);
          onClose();
        }, 900);
      } else if (emailMode === 'signup') {
        setIsEmailUnconfirmed(true);
        setInfoMsg('Account created. Check your email for the verification link before signing in.');
        setPassword('');
        setConfirmPassword('');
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
      setConfirmPassword('');
      setFullName('');
      setIsEditingUsername(false);
      setInfoMsg('Signed out. Sign in with the account that manages the team you want to control.');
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

  if (user) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#06122F]/88 p-4 backdrop-blur-md">
        <div className="relative w-full max-w-[520px] rounded-[16px] border border-[#193066] bg-[linear-gradient(180deg,#06122F_0%,#091736_55%,#193066_100%)] p-6 shadow-2xl">
          <button onClick={onClose} className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full border border-[#334F90] text-[#D6DEF0] hover:border-[#70D2AF] hover:text-white" aria-label="Close account panel"><X className="h-4 w-4" /></button>
          <div className="pr-12">
            <p className="font-['Outfit'] text-[14px] text-[#70D2AF]">AuctionVerse Account</p>
            <h2 className="mt-1 font-['Outfit'] text-[28px] font-semibold text-white">@{profile?.username || `user_${user.id.slice(0, 8)}`}</h2>
            <p className="mt-1 font-['Quicksand'] text-[14px] text-[#D6DEF0]">{user.email}</p>
          </div>

          {errorMsg && <div className="mt-5 flex items-start gap-2 rounded-[8px] border border-red-500/30 bg-red-500/10 p-3 text-[13px] text-red-200"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{errorMsg}</div>}
          {infoMsg && <div className="mt-5 rounded-[8px] border border-[#334F90] bg-[#0A1A41] p-3 text-[13px] text-[#D6DEF0]">{infoMsg}</div>}
          {saveSuccess && <div className="mt-5 flex items-center gap-2 rounded-[8px] border border-[#70D2AF] bg-[#17B57C]/10 p-3 text-[13px] text-[#9DE1C8]"><Check className="h-4 w-4" />Success.</div>}

          <div className="mt-6 rounded-[16px] border border-[#193066] bg-[#06122F]/70 p-5">
            {!isEditingUsername ? (
              <div className="flex items-center justify-between gap-3">
                <div><span className="block font-['Quicksand'] text-[12px] text-[#6B7CA4]">Public username</span><span className="font-['Outfit'] text-[18px] font-medium text-[#70D2AF]">@{profile?.username || `user_${user.id.slice(0, 8)}`}</span></div>
                <button onClick={() => { setNewUsername(profile?.username || ''); setIsEditingUsername(true); }} className="flex items-center gap-2 rounded-[8px] border border-[#70D2AF] px-3 py-2 font-['Outfit'] text-[14px] text-[#70D2AF]"><Edit2 className="h-3.5 w-3.5" />Edit</button>
              </div>
            ) : (
              <form onSubmit={handleSaveUsername} className="space-y-3">
                <label className="block font-['Quicksand'] text-[14px] text-white">New username</label>
                <input type="text" value={newUsername} onChange={(e) => setNewUsername(e.target.value)} maxLength={30} autoComplete="off" className="av-field" required disabled={loading} />
                <div className="flex gap-2"><button type="submit" disabled={loading} className="av-primary min-h-[44px] flex-1">Save</button><button type="button" onClick={() => setIsEditingUsername(false)} className="av-secondary min-h-[44px] flex-1">Cancel</button></div>
              </form>
            )}
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <button onClick={handleSwitchAccount} disabled={loading} className="av-secondary min-h-[50px]"><Repeat2 className="h-4 w-4" />Switch Account</button>
            <button onClick={handleSignOut} disabled={loading} className="flex min-h-[50px] items-center justify-center gap-2 rounded-[8px] border border-[#334F90] bg-[#0A1A41] px-4 font-['Outfit'] text-[16px] text-white hover:border-red-400/50"><LogOut className="h-4 w-4" />Sign Out</button>
          </div>
        </div>
      </div>
    );
  }

  const isSignup = emailMode === 'signup';
  const backgroundImage = isSignup ? SIGNUP_IMAGE : LOGIN_IMAGE;
  const glowImage = isSignup ? SIGNUP_GLOW : LOGIN_GLOW;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[#06122F]">
      <div className="relative min-h-screen overflow-hidden bg-[#06122F] p-5 sm:p-10">
        <img src={glowImage} alt="" className={`pointer-events-none absolute max-w-none opacity-100 ${isSignup ? 'left-[30%] top-[10%] h-[135%] w-[95%]' : '-left-[18%] -top-[22%] h-[150%] w-[95%]'}`} />
        <button onClick={onClose} className="absolute right-5 top-5 z-30 grid h-10 w-10 place-items-center rounded-full border border-[#334F90] bg-[#06122F]/80 text-[#D6DEF0] backdrop-blur-sm hover:border-[#70D2AF] hover:text-white" aria-label="Close authentication"><X className="h-4 w-4" /></button>

        <div className={`relative z-10 mx-auto flex min-h-[calc(100vh-40px)] max-w-[1432px] flex-col gap-10 lg:flex-row lg:items-start lg:gap-[176px] ${isSignup ? 'lg:flex-row-reverse' : ''}`}>
          <div className="relative min-h-[420px] flex-1 overflow-hidden rounded-[16px] lg:h-[888px] lg:min-h-0 lg:max-w-[714px]">
            <img src={backgroundImage} alt="" className={`absolute h-full max-w-none object-cover ${isSignup ? 'left-1/2 top-1/2 w-[148%] -translate-x-1/2 -translate-y-1/2' : 'left-1/2 top-1/2 w-[187%] -translate-x-1/2 -translate-y-1/2'}`} />
            <div className={`absolute inset-0 rounded-[16px] ${isSignup ? 'bg-[linear-gradient(180deg,rgba(6,18,47,.8),rgba(6,18,47,.35))]' : 'bg-[linear-gradient(180deg,rgba(6,18,47,.35),rgba(6,18,47,.8))]'}`} />
          </div>

          <div className={`mx-auto flex w-full max-w-[433px] flex-col items-center justify-center py-12 ${isSignup ? 'gap-10' : 'gap-[119px]'}`}>
            <AuthBrand signup={isSignup} onClick={onClose} />

            <form onSubmit={handleEmailAuth} className="flex w-full flex-col items-center gap-10">
              <div className="flex w-[388px] max-w-full items-center gap-6 rounded-[8px] bg-[#0A1A41] p-3">
                <button type="button" onClick={() => { setEmailMode('login'); setErrorMsg(null); setInfoMsg(null); }} className={`h-[38px] flex-1 rounded-[8px] px-4 font-['Outfit'] text-[16px] ${!isSignup ? 'border border-[#70D2AF] bg-[linear-gradient(90deg,#17B57C_0%,#0E6D4A_100%)] text-white' : 'text-white/50'}`}>Log-in</button>
                <button type="button" onClick={() => { setEmailMode('signup'); setErrorMsg(null); setInfoMsg(null); }} className={`h-[38px] flex-1 rounded-[8px] px-4 font-['Outfit'] text-[16px] ${isSignup ? 'border border-[#70D2AF] bg-[linear-gradient(90deg,#17B57C_0%,#0E6D4A_100%)] text-white' : 'text-white/50'}`}>Create Account</button>
              </div>

              {errorMsg && (
                <div className="flex w-full items-start gap-2 rounded-[8px] border border-red-500/30 bg-red-500/10 p-3 font-['Quicksand'] text-[13px] text-red-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div><span>{errorMsg}</span>{isEmailUnconfirmed && <p className="mt-1 text-[#D6DEF0]">Email verification protects accounts from sign-ups using someone else's address.</p>}</div>
                </div>
              )}
              {infoMsg && <div className="w-full rounded-[8px] border border-[#334F90] bg-[#0A1A41] p-3 font-['Quicksand'] text-[13px] text-[#D6DEF0]">{infoMsg}</div>}
              {saveSuccess && <div className="flex w-full items-center gap-2 rounded-[8px] border border-[#70D2AF] bg-[#17B57C]/10 p-3 font-['Quicksand'] text-[13px] text-[#9DE1C8]"><Check className="h-4 w-4" />Success.</div>}

              <div className="flex w-full flex-col gap-6">
                {isSignup && (
                  <label className="flex flex-col gap-2.5 font-['Quicksand'] text-[16px] font-medium text-white">
                    Name
                    <input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={80} autoComplete="name" placeholder="Enter your name" className="h-[58px] rounded-[8px] border border-[#334F90] bg-transparent px-4 font-['Quicksand'] text-[16px] font-normal text-white outline-none placeholder:text-[#334F90] focus:border-[#70D2AF]" required />
                  </label>
                )}

                <label className="flex flex-col gap-2.5 font-['Quicksand'] text-[16px] font-medium text-white">
                  {isSignup ? 'Email' : 'Username/Email'}
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="Enter your username or email here" className="h-[58px] rounded-[8px] border border-[#334F90] bg-transparent px-4 font-['Quicksand'] text-[16px] font-normal text-white outline-none placeholder:text-[#334F90] focus:border-[#70D2AF]" required />
                </label>

                <label className="flex flex-col gap-2.5 font-['Quicksand'] text-[16px] font-medium text-white">
                  Password
                  <span className="relative block">
                    <input type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} autoComplete={isSignup ? 'new-password' : 'current-password'} placeholder="Enter your password here" className="h-[58px] w-full rounded-[8px] border border-[#334F90] bg-transparent px-4 pr-12 font-['Quicksand'] text-[16px] font-normal text-white outline-none placeholder:text-[#334F90] focus:border-[#70D2AF]" required />
                    <button type="button" onClick={() => setShowPassword((v) => !v)} className="absolute right-4 top-1/2 -translate-y-1/2 text-[#334F90] hover:text-[#70D2AF]" aria-label="Toggle password visibility">{showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}</button>
                  </span>
                </label>

                {isSignup && (
                  <label className="flex flex-col gap-2.5 font-['Quicksand'] text-[16px] font-medium text-white">
                    Confirm Password
                    <span className="relative block">
                      <input type={showConfirmPassword ? 'text' : 'password'} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} minLength={8} autoComplete="new-password" placeholder="Enter your password here" className="h-[58px] w-full rounded-[8px] border border-[#334F90] bg-transparent px-4 pr-12 font-['Quicksand'] text-[16px] font-normal text-white outline-none placeholder:text-[#334F90] focus:border-[#70D2AF]" required />
                      <button type="button" onClick={() => setShowConfirmPassword((v) => !v)} className="absolute right-4 top-1/2 -translate-y-1/2 text-[#334F90] hover:text-[#70D2AF]" aria-label="Toggle confirm password visibility">{showConfirmPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}</button>
                    </span>
                  </label>
                )}

                {!isSignup && <button type="button" disabled={loading} onClick={handlePasswordReset} className="w-fit font-['Quicksand'] text-[14px] text-white underline underline-offset-2">Forgot Password?</button>}
              </div>

              <button type="submit" disabled={loading} className="flex h-[54px] w-full items-center justify-center rounded-[8px] border border-[#70D2AF] bg-[linear-gradient(90deg,#17B57C_0%,#0E6D4A_100%)] px-4 font-['Outfit'] text-[16px] font-normal text-white disabled:opacity-60">
                {loading ? <RefreshCw className="h-4 w-4 animate-spin" /> : (isSignup ? 'Create Account' : 'Log-in')}
              </button>

              <button type="button" onClick={() => setEmailMode(isSignup ? 'login' : 'signup')} className="font-['Quicksand'] text-[14px] text-white underline underline-offset-2">
                {isSignup ? 'Already have an account? Log-in.' : "Don’t have an account yet? Click here to create one."}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
