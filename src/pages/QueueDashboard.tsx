import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Hourglass, Sparkles, LogOut } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { uniqueChannelName, safeRemoveChannel } from '@/lib/realtime';

const QueueDashboard = () => {
  const navigate = useNavigate();
  const { user, profile, refreshProfile, signOut } = useAuth();
  const [tribeName, setTribeName] = useState<string | null>(profile?.tribe ?? null);
  const [ahead, setAhead] = useState<number | null>(null);

  const position = (profile as any)?.queue_position ?? null;
  const status = (profile as any)?.status ?? 'active';

  // Auto-redirect when promoted to active
  useEffect(() => {
    if (status === 'active' && profile?.tribe_id) {
      navigate('/feed', { replace: true });
    }
  }, [status, profile?.tribe_id, navigate]);

  // Resolve tribe name & ahead count
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (profile?.tribe_id && !tribeName) {
        const { data } = await supabase.from('tribes').select('name').eq('id', profile.tribe_id).maybeSingle();
        if (!cancelled && data) setTribeName(data.name);
      }
      if (profile?.tribe_id && position != null) {
        const { count } = await supabase
          .from('profiles')
          .select('user_id', { count: 'exact', head: true })
          .eq('tribe_id', profile.tribe_id)
          .eq('status', 'queued')
          .lt('queue_position', position);
        if (!cancelled) setAhead(count ?? 0);
      }
    })();
    return () => { cancelled = true; };
  }, [profile?.tribe_id, position, tribeName]);

  // Realtime: refresh profile when status flips
  useEffect(() => {
    if (!user?.id) return;
    const ch = supabase
      .channel(uniqueChannelName(`queue-${user.id}`))
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'profiles', filter: `user_id=eq.${user.id}` },
        () => { refreshProfile(); }
      )
      .subscribe();
    return () => { safeRemoveChannel(ch); };
  }, [user?.id, refreshProfile]);

  const message = useMemo(() => {
    if (position == null) return 'You are in the waiting room. Hang tight!';
    return `You are number ${position} in line for the ${tribeName ?? 'your'} Tribe!`;
  }, [position, tribeName]);

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4 py-12"
      style={{ paddingTop: 'max(env(safe-area-inset-top, 0px), 3rem)' }}
    >
      <Card className="w-full max-w-md border-primary/20 bg-card/60 backdrop-blur shadow-xl">
        <CardContent className="p-6 space-y-5 text-center">
          <div className="mx-auto w-16 h-16 rounded-full bg-gradient-to-br from-primary/20 to-secondary/20 flex items-center justify-center">
            <Hourglass className="w-8 h-8 text-primary animate-pulse" />
          </div>
          <div>
            <h1 className="text-xl font-bold bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
              You're on the waiting list
            </h1>
            <p className="text-sm text-muted-foreground mt-2">{message}</p>
          </div>

          <div className="rounded-xl border border-border/60 bg-muted/30 p-4">
            <p className="text-xs text-muted-foreground uppercase tracking-wide">Your position</p>
            <p className="text-4xl font-bold text-foreground mt-1">{position ?? '—'}</p>
            {ahead != null && (
              <p className="text-xs text-muted-foreground mt-1">{ahead} student{ahead === 1 ? '' : 's'} ahead of you</p>
            )}
          </div>

          <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <Sparkles className="w-3.5 h-3.5 text-primary" />
            <span>You'll be redirected automatically when a slot opens.</span>
          </div>

          <Button variant="ghost" className="w-full min-h-[44px]" onClick={async () => { await signOut(); navigate('/auth'); }}>
            <LogOut className="w-4 h-4 mr-2" /> Sign out
          </Button>
        </CardContent>
      </Card>
    </div>
  );
};

export default QueueDashboard;
