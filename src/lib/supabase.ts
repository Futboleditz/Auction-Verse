/// <reference types="vite/client" />
import { createClient } from '@supabase/supabase-js';

const env = (import.meta as any).env || {};

// Supabase URL + publishable key are public browser configuration, not service-role
// secrets. Prefer Vercel/Vite env vars, but keep safe production defaults so a
// missing Vercel variable can never crash the whole SPA before React renders.
const DEFAULT_SUPABASE_URL = 'https://ikivpztvhxwrbxzjqada.supabase.co';
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_z6Rsyoi0SMttNa5lo15q6g_7yM1cuc0';

export const supabaseUrl = String(env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL).trim();
export const supabaseAnonKey = String(env.VITE_SUPABASE_ANON_KEY || DEFAULT_SUPABASE_PUBLISHABLE_KEY).trim();

if (!/^https:\/\//i.test(supabaseUrl)) {
  throw new Error('AuctionVerse configuration error: VITE_SUPABASE_URL must use HTTPS.');
}

// Supabase's normal SPA storage is localStorage. The previous security pass moved
// sessions to a custom sessionStorage key, which unintentionally made existing
// users look logged out after closing/reopening a tab. That also hid their private
// leagues and AuctionVerse teams because RLS correctly requires authentication.
// Migrate an active custom-tab session back to Supabase's standard persistent key
// before the client initializes so no valid current session is thrown away.
if (typeof window !== 'undefined') {
  try {
    const projectRef = new URL(supabaseUrl).hostname.split('.')[0];
    const standardKey = `sb-${projectRef}-auth-token`;
    const customSession = window.sessionStorage.getItem('auctionverse.auth');
    if (customSession && !window.localStorage.getItem(standardKey)) {
      window.localStorage.setItem(standardKey, customSession);
    }
  } catch {
    // Storage migration is best-effort only; Supabase can still create a fresh session.
  }
}

export const supabaseAuthOptions = {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    // Use Supabase's default localStorage key so pre-existing authenticated users
    // remain recognized across refreshes, browser restarts and future deployments.
    storage: typeof window !== 'undefined' ? window.localStorage : undefined,
  },
};

export const supabase = createClient(supabaseUrl, supabaseAnonKey, supabaseAuthOptions);

export interface Profile {
  id: string;
  email: string;
  username: string;
  full_name: string | null;
  last_username_change_at: string | null;
  created_at: string;
  updated_at: string;
}

/** Trigger Google OAuth sign-in through Supabase Auth. */
export async function signInWithGoogle() {
  const response = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
    },
  });
  if (response.error) throw response.error;
  return response.data;
}

/** Sign in with email/password. Password handling stays inside Supabase Auth. */
export async function signInWithEmail(email: string, pass: string) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password: pass,
  });

  if (error) throw error;

  if (data?.user) {
    await ensureUserProfile(data.user);
  }

  return { data, error, session: data?.session ?? null, user: data?.user ?? null };
}

/** Sign up with email/password. Passwords are sent only to Supabase Auth. */
export async function signUpWithEmail(email: string, pass: string, fullName?: string) {
  const { data, error } = await supabase.auth.signUp({
    email,
    password: pass,
    options: {
      data: {
        full_name: fullName || email.split('@')[0],
      },
    },
  });

  if (error) throw error;

  if (data?.user) {
    await ensureUserProfile(data.user);
  }

  return { data, error, session: data?.session ?? null, user: data?.user ?? null };
}

/** Request a Supabase-managed password recovery link. */
export async function sendPasswordResetEmail(email: string) {
  const redirectTo = typeof window !== 'undefined' ? window.location.origin : undefined;
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
  if (error) throw error;
}

/** Complete password recovery after Supabase validates the recovery link. */
export async function updatePassword(newPassword: string) {
  const { data, error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw error;
  return data;
}

/** Sign out the current session. */
export async function signOut() {
  const response = await supabase.auth.signOut();
  if (response.error) throw response.error;
}

/** Fetch the caller's profile. RLS enforces ownership. */
export async function fetchUserProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id,email,username,full_name,last_username_change_at,created_at,updated_at')
    .eq('id', userId)
    .single();

  if (error) {
    if (error.code === 'PGRST116') return null;
    return null;
  }
  return data as Profile;
}

/** Ensure a profile row exists for the authenticated Supabase user. */
export async function ensureUserProfile(user: { id: string; email?: string; user_metadata?: any }): Promise<Profile | null> {
  if (!user?.id) return null;

  try {
    const existing = await fetchUserProfile(user.id);
    if (existing) return existing;

    const email = user.email || '';
    const username = `user_${user.id.slice(0, 8)}`;
    const fullName = user.user_metadata?.full_name || user.user_metadata?.name || (email ? email.split('@')[0] : 'Manager');

    const { data, error } = await supabase
      .from('profiles')
      .upsert({
        id: user.id,
        email,
        username,
        full_name: fullName,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'id' })
      .select('id,email,username,full_name,last_username_change_at,created_at,updated_at')
      .single();

    if (error) return null;
    return data as Profile;
  } catch {
    return null;
  }
}

/** Update the authenticated user's username. RLS protects the profile row. */
export async function updateUsername(userId: string, newUsername: string) {
  const { data, error } = await supabase
    .from('profiles')
    .update({
      username: newUsername,
      last_username_change_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', userId)
    .select('id,email,username,full_name,last_username_change_at,created_at,updated_at')
    .single();

  if (error) throw error;
  return data as Profile;
}

/** Permanently delete the authenticated account through a verified Edge Function. */
export async function deleteCurrentAccount() {
  const { data, error } = await supabase.functions.invoke('delete-account', {
    body: { confirmation: 'DELETE_MY_ACCOUNT' },
  });
  if (error) throw error;
  if (!data?.success) throw new Error(data?.error || 'Account deletion failed.');

  // Clear the local browser session even if the server-side user was already removed.
  try { await supabase.auth.signOut({ scope: 'local' }); } catch { /* local cleanup only */ }
  return data;
}
