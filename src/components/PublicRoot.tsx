import React, { useEffect, useState } from 'react';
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

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!mounted) return;
      const currentUser = session?.user ?? null;
      setUser(currentUser);
      if (currentUser) {
        const currentProfile = await ensureUserProfile(currentUser);
        if (mounted && currentProfile) setProfile(currentProfile);
      }
      if (mounted) setAuthReady(true);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      const currentUser = session?.user ?? null;
      if (!mounted) return;
      setUser(currentUser);
      if (currentUser) {
        const currentProfile = await ensureUserProfile(currentUser);
        if (mounted && currentProfile) setProfile(currentProfile);
      } else {
        setProfile(null);
      }
      setAuthReady(true);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  if (!authReady) {
    return <div className="min-h-screen bg-[#080A08]" aria-label="Loading AuctionVerse" />;
  }

  if (user) return <App />;

  return (
    <>
      <LandingPage onOpenAuthModal={() => setIsAuthModalOpen(true)} />
      <UserAuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        user={user}
        profile={profile}
        onProfileUpdated={(updatedProfile) => setProfile(updatedProfile)}
      />
    </>
  );
};
