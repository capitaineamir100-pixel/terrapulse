import { useCallback, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import type { Profile } from '../lib/database.types';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

interface UseAuthResult {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  needsOnboarding: boolean;
  authError: string | null;
  signInWithMagicLink: (email: string) => Promise<{ error: string | null }>;
  signInWithPassword: (email: string, password: string) => Promise<{ error: string | null }>;
  signUpWithPassword: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  setupProfile: (username: string, homeSectorId: string) => Promise<{ error: string | null }>;
  setProfileState: (next: Profile) => void;
  refreshProfile: () => Promise<void>;
}

const DEMO_PROFILE_KEY = 'terrapulse_v2_demo_profile';

export function useAuth(): UseAuthResult {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadProfile = useCallback(async (userId: string) => {
    if (!supabase) return;
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      setAuthError(error.message);
      setProfile(null);
      return;
    }
    setProfile(data);
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      try {
        const raw = localStorage.getItem(DEMO_PROFILE_KEY);
        if (raw) {
          setProfile(JSON.parse(raw) as Profile);
        }
      } catch {
        // Ignore storage error
      }
      setLoading(false);
      return;
    }

    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      if (data.session?.user) {
        loadProfile(data.session.user.id).finally(() => {
          if (active) setLoading(false);
        });
      } else {
        setLoading(false);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession?.user) {
        void loadProfile(nextSession.user.id);
      } else {
        setProfile(null);
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const setProfileState = useCallback((next: Profile) => {
    setProfile(next);
    if (!isSupabaseConfigured) {
      try {
        localStorage.setItem(DEMO_PROFILE_KEY, JSON.stringify(next));
      } catch {
        // Ignore quota errors
      }
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!supabase || !session?.user) return;
    await loadProfile(session.user.id);
  }, [loadProfile, session?.user]);

  const signInWithMagicLink = useCallback(async (email: string) => {
    setAuthError(null);
    if (!supabase) return { error: 'Supabase non configuré.' };
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: window.location.origin },
    });
    if (error) {
      setAuthError(error.message);
      return { error: error.message };
    }
    return { error: null };
  }, []);

  const signInWithPassword = useCallback(async (email: string, password: string) => {
    setAuthError(null);
    if (!supabase) return { error: 'Supabase non configuré.' };
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setAuthError(error.message);
      return { error: error.message };
    }
    return { error: null };
  }, []);

  const signUpWithPassword = useCallback(async (email: string, password: string) => {
    setAuthError(null);
    if (!supabase) return { error: 'Supabase non configuré.' };
    const { error } = await supabase.auth.signUp({ email, password });
    if (error) {
      setAuthError(error.message);
      return { error: error.message };
    }
    return { error: null };
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) {
      localStorage.removeItem(DEMO_PROFILE_KEY);
      setProfile(null);
      return;
    }
    await supabase.auth.signOut();
    setProfile(null);
  }, []);

  const setupProfile = useCallback(
    async (username: string, homeSectorId: string) => {
      setAuthError(null);
      const trimmed = username.trim();
      if (trimmed.length < 2 || trimmed.length > 24) {
        return { error: 'Le pseudo doit contenir entre 2 et 24 caractères.' };
      }

      if (!supabase) {
        const now = new Date().toISOString();
        const demoProfile: Profile = {
          id: 'demo-local-user',
          username: trimmed,
          home_country_id: null,
          home_sector_id: homeSectorId,
          points: 5,
          streak: 1,
          total_actions: 0,
          last_claim_date: null,
          last_action_date: null,
          created_at: now,
          updated_at: now,
        };
        setProfileState(demoProfile);
        return { error: null };
      }

      const { data, error } = await supabase.rpc('setup_sector_profile', {
        p_username: trimmed,
        p_home_sector_id: homeSectorId,
      });

      if (error) {
        setAuthError(error.message);
        return { error: error.message };
      }
      if (data) {
        setProfileState(data);
      }
      return { error: null };
    },
    [setProfileState]
  );

  // Demande l'onboarding si aucun profil ou si ancien profil V1 sans refuge d'attache
  const needsOnboarding = isSupabaseConfigured
    ? Boolean(session?.user && (!profile || !profile.home_sector_id))
    : !profile;

  return {
    session,
    user: session?.user ?? null,
    profile,
    loading,
    needsOnboarding,
    authError,
    signInWithMagicLink,
    signInWithPassword,
    signUpWithPassword,
    signOut,
    setupProfile,
    setProfileState,
    refreshProfile,
  };
}
