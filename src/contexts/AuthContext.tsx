import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { getCached, setCached } from '@/lib/swrCache';
import { uniqueChannelName, safeRemoveChannel } from '@/lib/realtime';

interface Profile {
  id: string;
  user_id: string;
  nickname: string;
  tribe: string;
  tribe_id: string | null;
  tribe_type: 'college' | 'media';
  is_verified: boolean;
  status?: 'active' | 'queued';
  queue_position?: number | null;
  year_of_study?: number | null;
  student_id_number?: string | null;
  portal_type?: string | null;
  entity_application?: 'brand_pending' | 'media_pending' | null;
  entity_application_name?: string | null;
  is_platform_owner?: boolean;
  verification_code?: string;
  student_id_url?: string;
  academic_level?: string;
  brand_name?: string;
  brand_logo_url?: string;
  brand_description?: string;
  avatar_url?: string;
  bio?: string;
  social_links?: Record<string, string>;
  whatsapp_number?: string;
  website_url?: string;
  points: number;
  role?: string | null;
  created_at: string;
  updated_at: string;
}

/** Columns `authenticated` is actually granted on public.profiles. */
export const PROFILE_COLUMNS =
  'id, user_id, nickname, tribe, tribe_id, tribe_type, is_verified, status, queue_position, ' +
  'academic_level, brand_name, brand_logo_url, brand_description, avatar_url, bio, social_links, ' +
  'whatsapp_number, website_url, points, role, terms_accepted_at, created_at, updated_at, ' +
  'entity_application, entity_application_name, is_platform_owner';

type AppRole = 'user' | 'tribe_admin' | 'super_admin' | 'vip_brand' | 'media_house';

// Platform admin roles (NOT business ownership roles)
const PLATFORM_ADMIN_ROLES: AppRole[] = ['super_admin', 'tribe_admin'];

// NOTE: Primary admin protection is now handled at database level via user_roles table
// The admin user ID '2a38112a-2371-4eea-b8f6-73adee211d94' has permanent super_admin role in the database

interface UserRole {
  role: AppRole;
  tribe?: string | null;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  isLoading: boolean;
  isAdmin: boolean; // true only for super_admin and tribe_admin (platform authority)
  isVipBrand: boolean;
  isMediaHouse: boolean;
  isSuperAdmin: boolean;
  isPlatformOwner: boolean;
  entityApplication: 'brand_pending' | 'media_pending' | null;
  adminTribe: string | null;
  signUp: (email: string, password: string) => Promise<{ error: Error | null }>;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [isVipBrand, setIsVipBrand] = useState(false);
  const [isMediaHouse, setIsMediaHouse] = useState(false);
  const [adminTribe, setAdminTribe] = useState<string | null>(null);

  const fetchProfile = async (userId: string) => {
    // SWR: hydrate instantly from cache, then refresh.
    const cached = await getCached<Profile>(`profile:${userId}`);
    if (cached) setProfile(cached);

    const { data, error } = await supabase
      .from('profiles')
      // Explicit column list: private columns (student_id_number, student_id_url,
      // verification_code, push_token, full_name, faculty, program...) are NOT
      // readable by `authenticated`, so `select('*')` fails with permission denied.
      // Those fields are only reachable through the self-only / admin-only RPCs.
      .select(PROFILE_COLUMNS)
      .eq('user_id', userId)
      .maybeSingle();

    if (!error && data) {
      setProfile(data as unknown as Profile);
      setCached(`profile:${userId}`, data as unknown as Profile);
    } else if (!cached) {
      setProfile(null);
    }
  };

  const checkAdminRole = async (userId: string) => {
    // Authorization is now fully handled by the database user_roles table
    // Primary admin protection is ensured at the database level
    const { data, error } = await supabase
      .from('user_roles')
      .select('role, tribe')
      .eq('user_id', userId);

    if (!error && data && data.length > 0) {
      const roles = data as UserRole[];
      const superAdminRole = roles.find(r => r.role === 'super_admin');
      const tribeAdminRole = roles.find(r => r.role === 'tribe_admin');
      const vipBrandRole = roles.find(r => r.role === 'vip_brand');
      const mediaHouseRole = roles.find(r => r.role === 'media_house');
      
      // isVipBrand / isMediaHouse = entity ownership markers (brand / page)
      setIsVipBrand(!!vipBrandRole);
      setIsMediaHouse(!!mediaHouseRole);
      
      // isAdmin = platform authority ONLY (super_admin or tribe_admin)
      // vip_brand / media_house are NOT platform admin roles — entity ownership markers
      if (superAdminRole) {
        setIsSuperAdmin(true);
        setIsAdmin(true);
        setAdminTribe(superAdminRole.tribe || null);
      } else if (tribeAdminRole) {
        setIsSuperAdmin(false);
        setIsAdmin(true);
        setAdminTribe(tribeAdminRole.tribe || null);
      } else {
        setIsSuperAdmin(false);
        setIsAdmin(false);
        setAdminTribe(null);
      }
    } else {
      setIsSuperAdmin(false);
      setIsAdmin(false);
      setIsVipBrand(false);
      setIsMediaHouse(false);
      setAdminTribe(null);
    }
  };

  const refreshProfile = async () => {
    if (user) {
      await fetchProfile(user.id);
      await checkAdminRole(user.id);
    }
  };

  useEffect(() => {
    let isMounted = true;

    // Listener for ONGOING auth changes (does NOT control initial isLoading)
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (!isMounted) return;
        setSession(session);
        setUser(session?.user ?? null);

        if (session?.user) {
          fetchProfile(session.user.id);
          checkAdminRole(session.user.id);
        } else {
          setProfile(null);
          setIsAdmin(false);
          setIsSuperAdmin(false);
          setIsVipBrand(false);
          setIsMediaHouse(false);
          setAdminTribe(null);
        }
      }
    );

    // INITIAL load — fetch session + role BEFORE setting isLoading false
    const initializeAuth = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!isMounted) return;

        setSession(session);
        setUser(session?.user ?? null);

        if (session?.user) {
          await Promise.all([
            fetchProfile(session.user.id),
            checkAdminRole(session.user.id),
          ]);
        }
      } catch (error) {
        console.error('Failed to get session:', error);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    initializeAuth();

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // Realtime subscription for profile changes (auto-redirect on verification)
  // Gated on confirmed session to avoid RLS errors during initial load.
  useEffect(() => {
    if (!user || isLoading) return;

    const channelName = uniqueChannelName(`profile-changes-${user.id}`);
    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'profiles',
          filter: `user_id=eq.${user.id}`
        },
        (payload) => {
          try {
            setProfile(payload.new as Profile);
          } catch (err) {
            console.warn('[AuthContext] profile update payload error', err);
          }
        }
      )
      .subscribe((status) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.warn('[AuthContext] profile channel status:', status);
        }
      });

    return () => {
      safeRemoveChannel(channel);
    };
  }, [user?.id, isLoading]);

  // Resilient Realtime: reconnect on tab/app resume
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const rt: any = (supabase as any).realtime;
        if (rt && typeof rt.isConnected === 'function' && !rt.isConnected()) {
          rt.connect?.();
        }
      } catch (err) {
        console.warn('[AuthContext] realtime reconnect failed', err);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleVisibility);
    };
  }, []);

  const signUp = async (email: string, password: string) => {
    const cap = await import('@capacitor/core').catch(() => ({ Capacitor: null as any }));
    const isNative = cap.Capacitor?.isNativePlatform?.() ?? false;
    const webBase = import.meta.env.VITE_APP_URL || (isNative ? 'https://mijedu.vercel.app' : window.location.origin);
    const redirectUrl = `${webBase}/`;
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: redirectUrl
      }
    });
    return { error: error ? new Error(error.message) : null };
  };

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password
    });
    return { error: error ? new Error(error.message) : null };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setProfile(null);
    setIsAdmin(false);
    setIsSuperAdmin(false);
    setIsVipBrand(false);
    setIsMediaHouse(false);
    setAdminTribe(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        isLoading,
        isAdmin,
        isVipBrand,
        isMediaHouse,
        isSuperAdmin,
        isPlatformOwner: !!profile?.is_platform_owner,
        entityApplication: profile?.entity_application ?? null,
        adminTribe,
        signUp,
        signIn,
        signOut,
        refreshProfile
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
