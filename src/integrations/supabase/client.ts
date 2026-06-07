// Supabase client (regenerated to force Vercel rebuild sync).
import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';

const SUPABASE_URL = 'https://abgvndknznaensqcahls.supabase.co';
const SUPABASE_PUBLISHABLE_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFiZ3ZuZGtuem5hZW5zcWNhaGxzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQwNTcyNTgsImV4cCI6MjA4OTYzMzI1OH0.JrOsCyLb57XQDrWEGod2D1FKlpHPSfNCDkL83eQ0hcM';

// Usage: import { supabase } from "@/integrations/supabase/client";
// detectSessionInUrl is FALSE because Capacitor cannot reliably parse URL
// hash callbacks inside the Android webview. The web routes that handle
// auth links (/auth/callback, /reset-password) explicitly call
// exchangeCodeForSession to recover the session from the URL.
export const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    storage: typeof window !== 'undefined' ? window.localStorage : undefined,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    flowType: 'pkce',
  },
});

export default supabase;
