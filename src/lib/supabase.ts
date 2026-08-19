/// <reference types="vite/client" />
import { createClient } from '@supabase/supabase-js';

const env = (import.meta as any).env || {};

export const supabaseUrl = env.VITE_SUPABASE_URL || 'https://ikivpztvhxwrbxzjqada.supabase.co';
const rawKey = env.VITE_SUPABASE_ANON_KEY || '';
const defaultAnonKey = 'sb_publishable_z6Rsyoi0SMttNa5lo15q6g_7yM1cuc0';
export const supabaseAnonKey = (rawKey && !rawKey.startsWith('http')) ? rawKey : defaultAnonKey;

export const supabaseAuthOptions = {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storageKey: 'supabase.auth.token',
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

/**
 * Trigger Google OAuth Sign-In via Supabase Auth
 */
export async function signInWithGoogle() {
  console.log('[Auth] Initiating signInWithOAuth for provider google...');
  const response = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
    },
  });
  console.log('[Auth] signInWithOAuth response:', response);
  if (response.error) throw response.error;
  return response.data;
}

/**
 * Sign in with Email and Password
 */
export async function signInWithEmail(email: string, pass: string) {
  console.log('[Auth] Calling signInWithPassword for email:', email);
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password: pass,
  });

  // User requested debug logs
  console.log("Login response:", data);
  console.log("Session:", data?.session ?? null);
  console.log("User:", data?.user ?? null);
  console.log("Error:", error ?? null);

  if (error) {
    console.error('[Auth] signInWithPassword error:', error);
    throw error;
  }

  if (data?.user) {
    try {
      await ensureUserProfile(data.user);
    } catch (pErr) {
      console.warn('[Auth] ensureUserProfile error during signIn:', pErr);
    }
  }

  return { data, error, session: data?.session ?? null, user: data?.user ?? null };
}

/**
 * Sign up with Email and Password
 */
export async function signUpWithEmail(email: string, pass: string, fullName?: string) {
  console.log('[Auth] Calling signUp for email:', email);
  const { data, error } = await supabase.auth.signUp({
    email,
    password: pass,
    options: {
      data: {
        full_name: fullName || email.split('@')[0],
      },
    },
  });

  console.log("SignUp response:", data);
  console.log("SignUp Session:", data?.session ?? null);
  console.log("SignUp User:", data?.user ?? null);
  console.log("SignUp Error:", error ?? null);

  if (error) {
    if (
      error.message?.toLowerCase().includes('already registered') ||
      error.message?.toLowerCase().includes('already exists')
    ) {
      console.log('[Auth] User already registered, switching to signInWithEmail...');
      return await signInWithEmail(email, pass);
    }
    console.error('[Auth] signUp error:', error);
    throw error;
  }

  let finalSession = data?.session ?? null;
  let finalUser = data?.user ?? null;

  // If signUp succeeded but returned no session, attempt auto signInWithPassword
  if (!finalSession && finalUser) {
    console.log('[Auth] signUp returned user without session. Attempting auto signInWithPassword...');
    try {
      const loginRes = await supabase.auth.signInWithPassword({
        email,
        password: pass,
      });
      if (loginRes.data?.session) {
        finalSession = loginRes.data.session;
        finalUser = loginRes.data.user;
      }
    } catch (lErr) {
      console.warn('[Auth] Auto signInWithPassword after signUp failed:', lErr);
    }
  }

  if (finalUser) {
    try {
      await ensureUserProfile(finalUser);
    } catch (pErr) {
      console.warn('[Auth] ensureUserProfile error during signUp:', pErr);
    }
  }

  return { data, error, session: finalSession, user: finalUser };
}

/**
 * Sign out current user session
 */
export async function signOut() {
  console.log('[Auth] Calling signOut...');
  const response = await supabase.auth.signOut();
  console.log('[Auth] signOut response:', response);
  if (response.error) throw response.error;
}

/**
 * Fetch profile from public.profiles table
 */
export async function fetchUserProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single();

  if (error) {
    if (error.code === 'PGRST116') {
      // Row not found
      return null;
    }
    console.error('Error fetching profile:', error);
    return null;
  }
  return data as Profile;
}

/**
 * Ensures a profile row exists in public.profiles for the given user.
 * If not found, creates one automatically via upsert.
 */
export async function ensureUserProfile(user: { id: string; email?: string; user_metadata?: any }): Promise<Profile | null> {
  if (!user || !user.id) return null;

  try {
    let existing = await fetchUserProfile(user.id);
    if (existing) return existing;

    console.log('[Auth] Profile missing for user, creating automatically in public.profiles...', user.id);
    const email = user.email || '';
    const username = `user_${user.id.slice(0, 8)}`;
    const fullName = user.user_metadata?.full_name || user.user_metadata?.name || (email ? email.split('@')[0] : 'Manager');

    const { data, error } = await supabase
      .from('profiles')
      .upsert({
        id: user.id,
        email: email,
        username: username,
        full_name: fullName,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'id' })
      .select()
      .single();

    if (error) {
      console.warn('[Auth] Could not upsert public.profiles row:', error.message);
      return null;
    }
    return data as Profile;
  } catch (err) {
    console.warn('[Auth] Exception in ensureUserProfile:', err);
    return null;
  }
}

/**
 * Update username in public.profiles table with timestamp tracking
 */
export async function updateUsername(userId: string, newUsername: string) {
  const { data, error } = await supabase
    .from('profiles')
    .update({
      username: newUsername,
      last_username_change_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', userId)
    .select()
    .single();

  if (error) throw error;
  return data as Profile;
}
