import { createContext } from 'react';
import type { User, Session } from '@supabase/supabase-js';

export interface Profile {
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

export interface AuthContextType {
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

export const AuthContext = createContext<AuthContextType | undefined>(undefined);
