import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { uniqueChannelName, safeRemoveChannel } from '@/lib/realtime';

export interface LeaderboardEntry {
  user_id: string;
  nickname: string;
  tribe: string;
  points: number;
  avatar_url: string | null;
  academic_level: string | null;
}

export interface TribeLeaderboardEntry {
  tribe: string;
  total_points: number;
  member_count: number;
}

export function useIndividualLeaderboard(limit = 50) {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const fetch = useCallback(async () => {
    const { data } = await supabase
      .from('profiles')
      .select('user_id, nickname, tribe, points, avatar_url, academic_level')
      .eq('is_verified', true)
      .order('points', { ascending: false })
      .limit(limit);

    if (data) {
      setEntries(data.map(d => ({ ...d, points: Number(d.points) || 0 })) as LeaderboardEntry[]);
    }
    setLoading(false);
  }, [limit]);

  useEffect(() => {
    fetch();

    // Refetch only when a verified user's points actually changed:
    // the server filter drops unverified-profile events, the payload
    // guard ignores avatar/nickname/status edits (which don't reshuffle
    // the board), and the debounce coalesces bursts of points awards
    // into a single refetch. Keeps realtime-triggered query load flat
    // as the user base grows.
    let debounceTimer: ReturnType<typeof setTimeout> | undefined;

    const channel = supabase
      .channel(uniqueChannelName('leaderboard-updates'))
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'profiles',
        filter: 'is_verified=eq.true',
      }, (payload: any) => {
        if (payload?.new?.points === payload?.old?.points) return;
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => { fetch(); }, 500);
      })
      .subscribe();

    return () => {
      clearTimeout(debounceTimer);
      safeRemoveChannel(channel);
    };
  }, [limit, fetch]);

  return { entries, loading, refetch: fetch };
}

export function useTribeLeaderboard(limit = 10) {
  const [entries, setEntries] = useState<TribeLeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetch = async () => {
      // Prefer server-side aggregation (get_tribe_leaderboard RPC — avoids
      // pulling every verified profile into the client). Falls back to
      // client-side grouping if the RPC isn't deployed yet.
      const { data, error } = await supabase.rpc('get_tribe_leaderboard', { p_limit: limit });

      if (!error && data) {
        setEntries(data as TribeLeaderboardEntry[]);
        setLoading(false);
        return;
      }

      // Fallback: aggregate points by tribe manually
      const { data: profiles } = await supabase
        .from('profiles')
        .select('tribe, points')
        .eq('is_verified', true)
        .not('tribe', 'is', null);

      if (profiles) {
        const tribeMap = new Map<string, { total: number; count: number }>();
        profiles.forEach((p: any) => {
          const tribe = p.tribe as string;
          const pts = Number(p.points) || 0;
          const existing = tribeMap.get(tribe) || { total: 0, count: 0 };
          tribeMap.set(tribe, { total: existing.total + pts, count: existing.count + 1 });
        });

        const sorted = Array.from(tribeMap.entries())
          .map(([tribe, { total, count }]) => ({
            tribe,
            total_points: total,
            member_count: count,
          }))
          .sort((a, b) => b.total_points - a.total_points)
          .slice(0, limit);

        setEntries(sorted);
      }
      setLoading(false);
    };

    fetch();

    // Same guarded subscription as the individual leaderboard: verified
    // users only, points-change payload guard, 500ms debounce so bursts
    // of awards coalesce into one RPC refetch.
    let debounceTimer: ReturnType<typeof setTimeout> | undefined;

    const channel = supabase
      .channel(uniqueChannelName('tribe-leaderboard-updates'))
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'profiles',
        filter: 'is_verified=eq.true',
      }, (payload: any) => {
        if (payload?.new?.points === payload?.old?.points) return;
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => { fetch(); }, 500);
      })
      .subscribe();

    return () => {
      clearTimeout(debounceTimer);
      safeRemoveChannel(channel);
    };
  }, [limit]);

  return { entries, loading };
}
