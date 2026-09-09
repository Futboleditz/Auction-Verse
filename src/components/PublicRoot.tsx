import React, { useEffect, useRef, useState } from 'react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import App from '../App';
import { LandingPage } from './LandingPage';
import { UserAuthModal } from './UserAuthModal';
import { ensureUserProfile, Profile, supabase } from '../lib/supabase';

export const PublicRoot: React.FC = () => {
  const [user, setUser] = useState<SupabaseUser | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [enteredApp, setEnteredApp] = useState(false);

  const loginRequested = useRef(false);

  useEffect(() => {
    let mounted = true;

    let receivedAuthEvent = false;
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!mounted || receivedAuthEvent) return;
      setUser(session?.user ?? null);
      setAuthReady(true);
    }).catch(() => {
      if (mounted && !receivedAuthEvent) setAuthReady(true);
    });

    // Session restoration and token refresh must not navigate away from the landing page.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      receivedAuthEvent = true;
      setUser(session?.user ?? null);
      setAuthReady(true);
      if (!session?.user) {
        setProfile(null);
        setEnteredApp(false);
      } else if (event === 'SIGNED_IN' && loginRequested.current) {
        loginRequested.current = false;
        setIsAuthModalOpen(false);
        setEnteredApp(true);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setProfile(null);
    if (user) {
      ensureUserProfile(user).then((currentProfile) => {
        if (!cancelled && currentProfile) setProfile(currentProfile);
      }).catch(() => {
        // The app retries profile loading independently.
      });
    }
    return () => { cancelled = true; };
  }, [user]);

  if (user && enteredApp) return <App />;

  const handleEnter = () => {
    if (!authReady) return;
    if (user) {
      setEnteredApp(true);
      return;
    }
    loginRequested.current = true;
    setIsAuthModalOpen(true);
  };

  return (
    <>
      <LandingPage onOpenAuthModal={handleEnter} isSignedIn={Boolean(user)} authReady={authReady} />
      <UserAuthModal
        isOpen={isAuthModalOpen}
        onClose={() => {
          loginRequested.current = false;
          setIsAuthModalOpen(false);
        }}
        user={user}
        profile={profile}
        onProfileUpdated={(updatedProfile) => setProfile(updatedProfile)}
      />
    </>
  );
};
