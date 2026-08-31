import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Flame, Share2, Volume2, VolumeX, Film } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';

interface Reel {
  id: string;
  content: string;
  media_url: string;
  user_id: string;
  fire_count: number;
  target_tribe: string | null;
  nickname?: string;
}

/**
 * Vertical short-video feed. Only the clip currently in view plays — a single
 * active <video> keeps memory low on Android/Capacitor webviews.
 */
const Reels = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [scope, setScope] = useState<'following' | 'global'>('following');
  const [reels, setReels] = useState<Reel[]>([]);
  const [loading, setLoading] = useState(true);
  const [muted, setMuted] = useState(true);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});

  const load = useCallback(async () => {
    setLoading(true);

    // "Following" = videos from tribes you follow, creators you follow
    // (brands/pages), plus your own posts.
    let followedTribes: string[] = [];
    let followedUserIds: string[] = [];
    if (scope === 'following' && user) {
      const { data: follows } = await supabase
        .from('entity_follows')
        .select('entity_id, entity_type')
        .eq('user_id', user.id);

      const tribeIds = (follows || []).filter(f => f.entity_type === 'tribe').map(f => f.entity_id);
      const brandIds = (follows || []).filter(f => f.entity_type === 'brand').map(f => f.entity_id);
      const hubIds = (follows || []).filter(f => f.entity_type === 'hub' || f.entity_type === 'vendor').map(f => f.entity_id);

      if (tribeIds.length > 0) {
        const { data: tribeRows } = await supabase.from('tribes').select('name').in('id', tribeIds);
        followedTribes = (tribeRows || []).map(t => t.name);
      }
      if (brandIds.length > 0) {
        const { data: brandRows } = await supabase.from('brands').select('user_id').in('id', brandIds);
        followedUserIds = (brandRows || []).map(b => b.user_id);
      }
      if (hubIds.length > 0) {
        // Hub/vendor follows are keyed by the owner's user id.
        followedUserIds = [...followedUserIds, ...hubIds];
      }
      followedUserIds = [...new Set([...followedUserIds, user.id])];
    }

    let query = supabase
      .from('posts')
      .select('id, content, media_url, media_type, user_id, fire_count, target_tribe')
      .eq('is_hidden', false)
      .like('media_type', 'video%')
      .order('created_at', { ascending: false })
      .limit(30);

    if (scope === 'following' && (followedTribes.length > 0 || followedUserIds.length > 0)) {
      const clauses: string[] = [];
      if (followedTribes.length > 0) {
        clauses.push(`target_tribe.in.(${followedTribes.map(t => `"${t}"`).join(',')})`);
      }
      if (followedUserIds.length > 0) {
        clauses.push(`user_id.in.(${followedUserIds.join(',')})`);
      }
      query = query.or(clauses.join(','));
    }


    const { data, error } = await query;
    if (error) {
      toast.error('Could not load reels');
      setLoading(false);
      return;
    }

    const rows = (data || []).filter(r => !!r.media_url) as Reel[];
    const userIds = [...new Set(rows.map(r => r.user_id))];
    if (userIds.length > 0) {
      const { data: profiles } = await supabase
        .from('profiles')
        .select('user_id, nickname')
        .in('user_id', userIds);
      const names = new Map((profiles || []).map(p => [p.user_id, p.nickname]));
      rows.forEach(r => { r.nickname = names.get(r.user_id) || 'Student'; });
    }

    setReels(rows);
    setLoading(false);
  }, [scope, user]);

  useEffect(() => { load(); }, [load]);

  // Play only the reel currently in view.
  useEffect(() => {
    if (!containerRef.current || reels.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const el = entry.target as HTMLElement;
          const video = videoRefs.current[el.dataset.reelId || ''];
          if (!video) return;
          if (entry.isIntersecting && entry.intersectionRatio > 0.7) {
            video.play().catch(() => undefined);
          } else {
            video.pause();
          }
        });
      },
      { threshold: [0, 0.7, 1] },
    );
    containerRef.current.querySelectorAll('[data-reel-id]').forEach(el => observer.observe(el));
    return () => observer.disconnect();
  }, [reels]);

  const react = async (reel: Reel) => {
    if (!user) { toast.error('Sign in to react'); return; }
    const { error } = await supabase
      .from('post_reactions')
      .insert({ post_id: reel.id, user_id: user.id, reaction_type: 'fire' });
    if (error) { toast.error('Already reacted'); return; }
    setReels(prev => prev.map(r => r.id === reel.id ? { ...r, fire_count: r.fire_count + 1 } : r));
  };

  const share = async (reel: Reel) => {
    const url = `${window.location.origin}/reels#${reel.id}`;
    try {
      if (navigator.share) await navigator.share({ title: 'Mijedu reel', url });
      else { await navigator.clipboard.writeText(url); toast.success('Link copied'); }
    } catch { /* user dismissed */ }
  };

  return (
    <div className="min-h-screen bg-background">
      <header
        className="fixed inset-x-0 top-0 z-30 flex items-center gap-2 bg-background/80 px-3 py-2 backdrop-blur"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.5rem)' }}
      >
        <Button variant="ghost" size="icon" aria-label="Back" onClick={() => navigate(-1)} className="min-h-11 min-w-11">
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <Tabs value={scope} onValueChange={(v) => setScope(v as 'following' | 'global')} className="flex-1">
          <TabsList className="grid w-full grid-cols-2 bg-muted/50">
            <TabsTrigger value="following" className="min-h-[40px]">Following</TabsTrigger>
            <TabsTrigger value="global" className="min-h-[40px]">Global</TabsTrigger>
          </TabsList>
        </Tabs>
        <Button
          variant="ghost"
          size="icon"
          aria-label={muted ? 'Unmute' : 'Mute'}
          className="min-h-11 min-w-11"
          onClick={() => setMuted(m => !m)}
        >
          {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
        </Button>
      </header>

      {loading ? (
        <div className="flex h-screen items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      ) : reels.length === 0 ? (
        <div className="flex h-screen flex-col items-center justify-center gap-3 px-8 text-center">
          <Film className="h-12 w-12 text-muted-foreground" />
          <p className="text-muted-foreground">
            {scope === 'following' ? 'No reels from tribes you follow yet.' : 'No reels yet — post a vertical video to start.'}
          </p>
        </div>
      ) : (
        <div
          ref={containerRef}
          className="h-screen snap-y snap-mandatory overflow-y-scroll"
          style={{ overscrollBehavior: 'contain' }}
        >
          {reels.map((reel) => (
            <section
              key={reel.id}
              data-reel-id={reel.id}
              className="relative flex h-screen snap-start items-center justify-center bg-card"
            >
              <video
                ref={(el) => { videoRefs.current[reel.id] = el; }}
                src={reel.media_url}
                className="h-full w-full object-contain"
                loop
                muted={muted}
                playsInline
                preload="none"
              />

              <div className="absolute bottom-24 left-4 right-20">
                <p className="text-sm font-semibold text-foreground">{reel.nickname}</p>
                <p className="mt-1 line-clamp-3 text-sm text-foreground/85">{reel.content}</p>
              </div>

              <div className="absolute bottom-24 right-4 flex flex-col items-center gap-4">
                <button
                  onClick={() => react(reel)}
                  aria-label="React with fire"
                  className="flex min-h-11 min-w-11 flex-col items-center justify-center rounded-full bg-background/70 p-2"
                >
                  <Flame className="h-5 w-5 text-primary" />
                  <span className="text-[11px] text-foreground">{reel.fire_count}</span>
                </button>
                <button
                  onClick={() => share(reel)}
                  aria-label="Share reel"
                  className="flex min-h-11 min-w-11 items-center justify-center rounded-full bg-background/70 p-2"
                >
                  <Share2 className="h-5 w-5 text-foreground" />
                </button>
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};

export default Reels;
