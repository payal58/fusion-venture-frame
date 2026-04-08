'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { Session, User } from '@supabase/supabase-js';
import type { Profile } from '@/lib/types';

type Role = Profile['role'] | null;

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [role, setRole] = useState<Role>(null);
  const [loading, setLoading] = useState(true);
  /** Avoid flashing loading + refetching profile on token refresh (common when switching browser tabs). */
  const lastProfileFetchedForUserId = useRef<string | null>(null);

  async function fetchProfile(userId: string) {
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();
    return data as Profile | null;
  }

  useEffect(() => {
    let isMounted = true;

    const syncFromSession = async (session: Session | null) => {
      if (!isMounted) return;
      if (session?.user) {
        const uid = session.user.id;
        setUser(session.user);

        if (lastProfileFetchedForUserId.current === uid) {
          return;
        }

        lastProfileFetchedForUserId.current = uid;
        setLoading(true);
        try {
          const loadedProfile = await fetchProfile(uid);
          if (!isMounted) return;
          setProfile(loadedProfile);
          setRole(loadedProfile?.role ?? null);
        } catch {
          lastProfileFetchedForUserId.current = null;
        } finally {
          if (isMounted) setLoading(false);
        }
      } else {
        lastProfileFetchedForUserId.current = null;
        setUser(null);
        setProfile(null);
        setRole(null);
        setLoading(false);
      }
    };

    supabase.auth.getSession().then(({ data: { session } }) => {
      void syncFromSession(session);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      void syncFromSession(session);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const getAccessToken = useCallback(async (): Promise<string | null> => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    return session?.access_token ?? null;
  }, []);

  return { user, profile, role, loading, getAccessToken };
}

