import { useState, useEffect, useCallback, useRef } from 'react';
import { motion } from 'framer-motion';
import { Users, Plus, Megaphone, MessagesSquare } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { useSimulatedAuth } from '@/hooks/useSimulatedAuth';
import { FeedSkeleton } from '@/components/FeedSkeleton';
import PostCard from '@/components/PostCard';
import CreatePostModal from '@/components/CreatePostModal';
import ImmersiveHeader from '@/components/ImmersiveHeader';
import BillboardCard from '@/components/BillboardCard';
import { useScrollVisibility } from '@/hooks/useScrollVisibility';
import { supabase } from '@/integrations/supabase/client';
import { useNavigate } from 'react-router-dom';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { uniqueChannelName, safeRemoveChannel } from '@/lib/realtime';

interface PostWithProfile {
  id: string;
  content: string;
  fire_count: number;
  report_count: number;
  is_hidden: boolean;
  created_at: string;
  user_id: string;
  visibility?: string;
  target_tribe?: string | null;
  media_url?: string | null;
  media_type?: string | null;
  is_pinned?: boolean;
  is_announcement?: boolean;
  profiles: {
    nickname: string;
    tribe: string;
    academic_level?: string | null;
    avatar_url?: string | null;
  } | null;
}

interface Tribe {
  id: string;
  name: string;
}

interface Billboard {
  id: string;
  image_url: string;
  link_url: string | null;
}

const TribeFeed = () => {
  const { user, isSuperAdmin: realIsSuperAdmin } = useAuth();
  const { profile, isAdmin, isSuperAdmin, adminTribe } = useSimulatedAuth();
  const navigate = useNavigate();
  const { isVisible, forceShow } = useScrollVisibility({ threshold: 80 });
  const [activeNav, setActiveNav] = useState<'home' | 'discover' | 'chat' | 'market'>('chat');
  const [posts, setPosts] = useState<PostWithProfile[]>([]);
  const [userReactions, setUserReactions] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [tribes, setTribes] = useState<Tribe[]>([]);
  const [selectedTribe, setSelectedTribe] = useState<string>('');
  const [billboards, setBillboards] = useState<Billboard[]>([]);
  const [hasMore, setHasMore] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const cursorRef = useRef<{ created_at: string; id: string } | null>(null);
  const [tribeMemberCount, setTribeMemberCount] = useState<number | null>(null);
  const [subView, setSubView] = useState<'announcements' | 'community'>('community');
  const [pinned, setPinned] = useState<PostWithProfile[]>([]);
  const PAGE_SIZE = 15;

  const userTribe = profile?.tribe || '';
  
  // Super admins can select any tribe to view; admins see their assigned tribe; users see their own tribe
  const effectiveTribe = (realIsSuperAdmin && selectedTribe) ? selectedTribe : userTribe;

  // Fetch tribes for super admin tribe selector
  const fetchTribes = useCallback(async () => {
    const { data } = await supabase
      .from('tribes')
      .select('id, name')
      .eq('is_visible', true)
      .order('name');
    if (data) {
      setTribes(data);
      if (data.length > 0) {
        // Default to user's own tribe if available
        setSelectedTribe(prev => prev || userTribe || data[0].name);
      }
    }
  }, [userTribe]);

  useEffect(() => {
    if (realIsSuperAdmin) {
      fetchTribes();
    }
  }, [realIsSuperAdmin, fetchTribes]);

  // Fetch approved billboards
  useEffect(() => {
    const fetchBillboards = async () => {
      const { data } = await supabase
        .from('banners')
        .select('id, image_url, link_url')
        .eq('status', 'approved')
        .eq('is_active', true)
        .order('created_at', { ascending: false })
        .limit(10);
      
      if (data) {
        setBillboards(data);
      }
    };
    
    fetchBillboards();
  }, []);

  // Function to inject billboards into posts (every 5 posts)
  const getInterleavedContent = () => {
    const result: (PostWithProfile | { type: 'billboard'; data: Billboard })[] = [];
    let billboardIndex = 0;
    
    (posts ?? []).forEach((post, index) => {
      result.push(post);
      
      if ((index + 1) % 5 === 0 && billboardIndex < billboards.length) {
        result.push({ type: 'billboard', data: billboards[billboardIndex] });
        billboardIndex++;
      }
    });
    
    return result;
  };

  const fetchPosts = useCallback(async (loadMore = false) => {
    if (!effectiveTribe) {
      setIsLoading(false);
      return;
    }

    let query = supabase
      .from('posts')
      .select('id, content, fire_count, report_count, is_hidden, created_at, user_id, visibility, target_tribe, media_url, media_type, is_pinned, is_announcement')
      .eq('visibility', 'private')
      .eq('target_tribe', effectiveTribe)
      .eq('is_announcement', subView === 'announcements')
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(PAGE_SIZE);

    const activeCursor = loadMore ? cursorRef.current : null;
    if (activeCursor) {
      query = query.or(`created_at.lt.${activeCursor.created_at},and(created_at.eq.${activeCursor.created_at},id.lt.${activeCursor.id})`);
    }

    const { data: postsData, error: postsError } = await query;

    if (postsError) {
      console.error('Error fetching posts:', postsError);
      setIsLoading(false);
      setIsRefreshing(false);
      setIsLoadingMore(false);
      return;
    }

    if (!postsData || postsData.length === 0) {
      if (!loadMore) setPosts([]);
      setHasMore(false);
      setIsLoading(false);
      setIsRefreshing(false);
      setIsLoadingMore(false);
      return;
    }

    setHasMore(postsData.length === PAGE_SIZE);
    const lastItem = postsData[postsData.length - 1];
    cursorRef.current = { created_at: lastItem.created_at, id: lastItem.id };

    const userIds = [...new Set(postsData.map(p => p.user_id))];
    const { data: profilesData } = await supabase
      .from('profiles')
      .select('user_id, nickname, tribe, academic_level, avatar_url')
      .in('user_id', userIds);
    const profilesMap = new Map(
      (profilesData || []).map(p => [p.user_id, { nickname: p.nickname, tribe: p.tribe, academic_level: p.academic_level, avatar_url: p.avatar_url }])
    );
    const postsWithProfiles: PostWithProfile[] = postsData.map(post => ({
      ...post,
      profiles: profilesMap.get(post.user_id) || { nickname: 'Community Member', tribe: effectiveTribe, academic_level: null, avatar_url: null }
    }));

    if (loadMore) {
      setPosts(prev => [...prev, ...postsWithProfiles]);
    } else {
      setPosts(postsWithProfiles);
    }
    setIsLoading(false);
    setIsRefreshing(false);
    setIsLoadingMore(false);
  }, [effectiveTribe, subView]);

  // Sticky strip: up to 3 pinned official announcements for this tribe.
  const fetchPinned = useCallback(async () => {
    if (!effectiveTribe) { setPinned([]); return; }
    const { data } = await supabase
      .from('posts')
      .select('id, content, created_at, user_id, is_pinned, is_announcement')
      .eq('target_tribe', effectiveTribe)
      .eq('is_announcement', true)
      .eq('is_pinned', true)
      .eq('is_hidden', false)
      .order('created_at', { ascending: false })
      .limit(3);
    setPinned((data as unknown as PostWithProfile[]) || []);
  }, [effectiveTribe]);

  const fetchTribeMemberCount = useCallback(async () => {
    if (!effectiveTribe) {
      setTribeMemberCount(0);
      return;
    }
    const { count, error } = await supabase
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('tribe', effectiveTribe);

    if (error) {
      console.error('Error fetching tribe member count:', error);
      setTribeMemberCount(0);
    } else {
      setTribeMemberCount(count);
    }
  }, [effectiveTribe]);

  const fetchUserReactions = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase
      .from('post_reactions')
      .select('post_id')
      .eq('user_id', user.id);
    if (data) {
      setUserReactions(data.map(r => r.post_id));
    }
  }, [user]);

  useEffect(() => {
    fetchPosts();
    fetchUserReactions();
    fetchTribeMemberCount();
    fetchPinned();

    const channel = supabase
      .channel(uniqueChannelName('tribe-feed'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'posts' }, () => {
        fetchPosts();
        fetchPinned();
      })
      .subscribe();

    return () => {
      safeRemoveChannel(channel);
    };
  }, [user, effectiveTribe, fetchPosts, fetchUserReactions, fetchTribeMemberCount, fetchPinned]);

  const changeSubView = (v: 'announcements' | 'community') => {
    if (v === subView) return;
    cursorRef.current = null;
    setHasMore(true);
    setIsLoading(true);
    setSubView(v);
  };

  const handleNavClick = (item: 'home' | 'discover' | 'chat' | 'market') => {
    setActiveNav(item);
    switch (item) {
      case 'home': navigate('/feed'); break;
      case 'discover': navigate('/explore'); break;
      case 'chat': break;
      case 'market': navigate('/market'); break;
    }
  };

  const handleRefresh = () => {
    setIsRefreshing(true);
    setHasMore(true);
    cursorRef.current = null;
    fetchPosts();
    fetchUserReactions();
    fetchPinned();
  };

  const handleLoadMore = () => {
    if (!isLoadingMore && hasMore) {
      setIsLoadingMore(true);
      fetchPosts(true);
    }
  };

  const handleReactionChange = () => {
    fetchPosts();
    fetchUserReactions();
  };

  const handleContentTap = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button, a, [role="button"]')) return;
    if (!isVisible) forceShow();
  };

  return (
    <div className="min-h-screen bg-background pb-24" onClick={handleContentTap}>

      <ImmersiveHeader 
        title={`${effectiveTribe} Bwalo`}
        subtitle="Private tribe content"
        isVisible={isVisible}
        onRefresh={handleRefresh}
      />

      <div className="lg:hidden" style={{ height: 'calc(env(safe-area-inset-top, 0px) + 4rem)' }} />

      {/* Super Admin tribe selector - replaces god view */}
      {realIsSuperAdmin && tribes.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mx-4 mt-4 p-3 rounded-xl bg-primary/5 border border-primary/20"
        >
          <div className="flex items-center gap-3">
            <Users className="w-5 h-5 text-primary" />
            <div className="flex-1">
              <p className="text-xs text-muted-foreground mb-1">Viewing tribe feed</p>
              <Select value={selectedTribe} onValueChange={setSelectedTribe}>
                <SelectTrigger className="h-8 bg-background/50">
                  <SelectValue placeholder="Select tribe" />
                </SelectTrigger>
                <SelectContent>
                  {tribes.map(t => (
                    <SelectItem key={t.id} value={t.name}>{t.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </motion.div>
      )}

      {/* Tribe info banner */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="mx-4 mt-4 p-4 rounded-xl bg-gradient-to-r from-primary/10 to-secondary/10 border border-primary/20"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center">
            <Users className="w-5 h-5 text-primary" />
          </div>
          <div className="flex-1">
            <h2 className="text-foreground font-semibold">{effectiveTribe} Private Bwalo</h2>
            <p className="text-muted-foreground text-sm">
              {tribeMemberCount !== null ? `${tribeMemberCount} members` : 'Loading...'} • Posts visible only to {effectiveTribe} members
            </p>
          </div>
        </div>
      </motion.div>

      {/* Announcements / Community switch */}
      <div className="px-4 mt-4">
        <Tabs value={subView} onValueChange={(v) => changeSubView(v as 'announcements' | 'community')}>
          <TabsList className="grid w-full grid-cols-2 bg-muted/50">
            <TabsTrigger value="announcements" className="flex items-center gap-2 min-h-[44px]">
              <Megaphone className="w-4 h-4" />
              Announcements
            </TabsTrigger>
            <TabsTrigger value="community" className="flex items-center gap-2 min-h-[44px]">
              <MessagesSquare className="w-4 h-4" />
              Community
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Sticky pinned announcements (max 3) */}
      {pinned.length > 0 && (
        <div className="sticky top-0 z-20 mx-4 mt-3 space-y-2">
          {pinned.map((p) => (
            <button
              key={`pinned-${p.id}`}
              onClick={() => changeSubView('announcements')}
              className="w-full text-left rounded-xl border border-primary/30 bg-card/95 backdrop-blur px-3 py-2 shadow-sm"
            >
              <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-primary">
                <Megaphone className="w-3.5 h-3.5" /> Pinned
              </span>
              <p className="mt-1 text-sm text-foreground line-clamp-2">{p.content}</p>
            </button>
          ))}
        </div>
      )}

      {/* Posts */}
      <div className="px-4 py-6 space-y-4">
        {isLoading ? (
          <FeedSkeleton count={3} />
        ) : posts.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center py-16 px-6"
          >
            <div className="relative w-32 h-32 mx-auto mb-6">
              <div className="absolute inset-0 rounded-full bg-gradient-to-br from-primary/20 to-secondary/20 animate-pulse" />
              <div className="absolute inset-2 rounded-full bg-gradient-to-br from-primary/10 to-secondary/10 flex items-center justify-center">
                <span className="text-6xl">🫖</span>
              </div>
            </div>
            <h3 className="text-xl font-bold text-foreground mb-2">
              {subView === 'announcements' ? 'No announcements yet' : 'No tea spilled here yet'}
            </h3>
            <p className="text-muted-foreground mb-6">
              Be the first to share something with your tribe!
            </p>
            {isAdmin && (
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => setShowCreateModal(true)}
                className="px-6 py-3 rounded-full bg-gradient-to-r from-primary to-secondary text-white font-medium shadow-lg shadow-primary/30"
              >
                <Plus className="w-4 h-4 inline mr-2" />
                Create First Post
              </motion.button>
            )}
          </motion.div>
        ) : (
          getInterleavedContent().map((item, index) => {
            if ('type' in item && item.type === 'billboard') {
              return (
                <BillboardCard
                  key={`billboard-${item.data.id}`}
                  imageUrl={item.data.image_url}
                  linkUrl={item.data.link_url}
                  index={index}
                />
              );
            }
            
            const post = item as PostWithProfile;
            return (
              <PostCard
                key={post.id}
                post={post}
                index={index}
                userReactions={userReactions}
                onReactionChange={handleReactionChange}
                showModeration={isAdmin || isSuperAdmin}
              />
            );
          })
        )}

        {hasMore && !isLoading && posts.length > 0 && (
          <div className="flex justify-center py-4">
            <Button
              variant="outline"
              onClick={handleLoadMore}
              disabled={isLoadingMore}
              className="px-6"
            >
              {isLoadingMore ? (
                <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
              ) : (
                'Load more'
              )}
            </Button>
          </div>
        )}

        {!hasMore && posts.length > 0 && (
          <div className="text-center py-6">
            <p className="text-muted-foreground text-sm">You've seen all the tribe tea ☕</p>
          </div>
        )}
      </div>

      {isAdmin && (
        <motion.button
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ delay: 0.5, type: 'spring' }}
          onClick={() => setShowCreateModal(true)}
          className="fixed bottom-24 right-4 z-50 w-14 h-14 rounded-full bg-gradient-to-r from-primary to-secondary flex items-center justify-center shadow-lg shadow-primary/30 hover:scale-110 transition-transform"
          aria-label="Create post"
        >
          <Plus className="w-6 h-6 text-white" />
        </motion.button>
      )}

      

      <CreatePostModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onPostCreated={() => { fetchPosts(); fetchPinned(); }}
        defaultVisibility="private"
        defaultTribe={effectiveTribe}
        defaultAnnouncement={subView === 'announcements'}
      />
    </div>
  );
};

export default TribeFeed;
