import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageSquare, Users, ArrowLeft, Clock, Flame, Lock, Globe, Timer } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import BottomNav from '@/components/BottomNav';
import { notify } from '@/lib/notifications';
import { uniqueChannelName, safeRemoveChannel } from '@/lib/realtime';

interface RoomWithDetails {
  id: string;
  title: string;
  created_at: string;
  tribe: string | null;
  is_active: boolean;
  last_activity_at: string | null;
  post_visibility: string;
  post_tribe: string | null;
  fire_count: number;
  message_count: number;
  created_by: string | null;
  creator_nickname: string | null;
  creator_avatar: string | null;
}

const ROOM_GRADIENTS = [
  'from-neon-purple/60 to-neon-pink/60',
  'from-primary/60 to-secondary/60',
  'from-neon-green/50 to-primary/50',
  'from-brand-orange/50 to-neon-pink/50',
];

const roomGradient = (id: string) => {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) | 0;
  return ROOM_GRADIENTS[Math.abs(hash) % ROOM_GRADIENTS.length];
};

const roomInitials = (title: string) =>
  title.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase()).join('') || 'R';

const PAGE_SIZE = 20;
const ROOM_TTL_HOURS = 24;

const Rooms = () => {
  const { user, profile, isSuperAdmin } = useAuth();
  const navigate = useNavigate();
  const [activeNav, setActiveNav] = useState<'home' | 'discover' | 'chat' | 'market'>('chat');
  const [rooms, setRooms] = useState<RoomWithDetails[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [hasMore, setHasMore] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [cursor, setCursor] = useState<{ created_at: string; id: string } | null>(null);
  const [showExpired, setShowExpired] = useState(false);

  const enrichRooms = useCallback(async (roomsData: any[]): Promise<RoomWithDetails[]> => {
    if ((!profile?.tribe && !isSuperAdmin) || roomsData.length === 0) return [];

    const postIds = roomsData.filter(r => r.post_id).map(r => r.post_id);
    const roomIds = roomsData.map(r => r.id);
    const creatorIds = [...new Set(roomsData.map(r => r.created_by).filter(Boolean))] as string[];

    const [postsResult, countsResult, creatorsResult] = await Promise.all([
      postIds.length > 0
        ? supabase.from('posts').select('id, visibility, target_tribe, fire_count').in('id', postIds)
        : Promise.resolve({ data: [] }),
      supabase.rpc('get_room_message_counts', { room_ids: roomIds }),
      creatorIds.length > 0
        ? supabase.from('profiles').select('user_id, nickname, avatar_url').in('user_id', creatorIds)
        : Promise.resolve({ data: [] })
    ]);

    const postsMap = new Map(
      (postsResult.data || []).map(p => [p.id, { visibility: p.visibility, target_tribe: p.target_tribe, fire_count: p.fire_count }])
    );

    const creatorsMap = new Map(
      (creatorsResult.data || []).map(p => [p.user_id, { nickname: p.nickname, avatar_url: p.avatar_url }])
    );

    const messageCountMap = new Map<string, number>();
    (countsResult.data || []).forEach((r: any) => {
      messageCountMap.set(r.room_id, Number(r.message_count));
    });

    return roomsData
      .map(room => {
        const postInfo = room.post_id ? postsMap.get(room.post_id) : null;
        const creator = room.created_by ? creatorsMap.get(room.created_by) : null;
        return {
          id: room.id,
          title: room.title,
          created_at: room.created_at,
          tribe: room.tribe,
          is_active: room.is_active,
          last_activity_at: room.last_activity_at,
          post_visibility: postInfo?.visibility || 'public',
          post_tribe: postInfo?.target_tribe || null,
          fire_count: postInfo?.fire_count || 0,
          message_count: messageCountMap.get(room.id) || 0,
          created_by: room.created_by ?? null,
          creator_nickname: creator?.nickname ?? null,
          creator_avatar: creator?.avatar_url ?? null
        };
      })
      .filter(room => {
        if (isSuperAdmin) return true;
        if (room.post_visibility === 'public') return true;
        if (room.post_visibility === 'private') {
          return room.post_tribe === profile?.tribe || room.tribe === profile?.tribe;
        }
        return false;
      });
  }, [profile?.tribe, isSuperAdmin]);

  const fetchRooms = useCallback(async (loadMore: boolean, explicitCursor?: { created_at: string; id: string } | null) => {
    if (!profile?.tribe && !isSuperAdmin) { setIsLoading(false); return; }

    if (loadMore) setIsLoadingMore(true);
    else setIsLoading(true);

    let query = supabase
      .from('rooms')
      .select('id, title, created_at, tribe, post_id, is_active, last_activity_at, created_by');

    // Super admins see all rooms; regular users filter by tribe
    if (!isSuperAdmin && profile?.tribe) {
      query = query.or(`tribe.eq.${profile.tribe},tribe.eq.global,tribe.is.null`);
    }

    query = query
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(PAGE_SIZE);

    // By default only show active rooms
    if (!showExpired) {
      query = query.eq('is_active', true);
    }

    const activeCursor = loadMore ? (explicitCursor ?? null) : null;
    if (activeCursor) {
      query = query.or(`created_at.lt.${activeCursor.created_at},and(created_at.eq.${activeCursor.created_at},id.lt.${activeCursor.id})`);
    }

    const { data: roomsData, error } = await query;

    if (error) {
      console.error('Error fetching rooms:', error);
      setIsLoading(false);
      setIsLoadingMore(false);
      return;
    }

    if (!roomsData || roomsData.length === 0) {
      if (!loadMore) setRooms([]);
      setHasMore(false);
      setIsLoading(false);
      setIsLoadingMore(false);
      return;
    }

    setHasMore(roomsData.length === PAGE_SIZE);
    const lastItem = roomsData[roomsData.length - 1];
    setCursor({ created_at: lastItem.created_at, id: lastItem.id });

    const enriched = await enrichRooms(roomsData);

    if (loadMore) {
      setRooms(prev => [...prev, ...enriched]);
    } else {
      setRooms(enriched);
    }
    setIsLoading(false);
    setIsLoadingMore(false);
  }, [profile?.tribe, showExpired, isSuperAdmin, enrichRooms]);

  useEffect(() => {
    fetchRooms(false);

    const channel = supabase
      .channel(uniqueChannelName('rooms-list'))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'rooms' }, (payload) => {
        const r: any = payload.new;
        // Don't notify the creator about their own room
        if (r?.user_id && user?.id && r.user_id !== user.id && r?.title) {
          // Only if room is in user's tribe (or global)
          if (isSuperAdmin || !r.tribe || r.tribe === profile?.tribe || r.tribe === 'global') {
            notify.newRoom(r.title, r.id);
          }
        }
        setCursor(null);
        setHasMore(true);
        fetchRooms(false);
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'rooms' }, () => {
        setCursor(null);
        setHasMore(true);
        fetchRooms(false);
      })
      .subscribe();

    return () => { safeRemoveChannel(channel); };
  }, [profile?.tribe, showExpired, user?.id, isSuperAdmin, fetchRooms]);

  const handleNavClick = (item: 'home' | 'discover' | 'chat' | 'market') => {
    if (item === 'home') navigate('/feed');
    else if (item === 'discover') navigate('/explore');
    else if (item === 'chat') navigate('/tribe-feed');
    else if (item === 'market') navigate('/market');
    else setActiveNav(item);
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffHrs = Math.floor(diffMs / (1000 * 60 * 60));
    if (diffHrs < 1) return 'Just now';
    if (diffHrs < 24) return `${diffHrs}h ago`;
    return `${Math.floor(diffHrs / 24)}d ago`;
  };

  const getTimeRemaining = (lastActivityAt: string | null) => {
    if (!lastActivityAt) return null;
    const lastActivity = new Date(lastActivityAt);
    const expiresAt = new Date(lastActivity.getTime() + ROOM_TTL_HOURS * 60 * 60 * 1000);
    const now = new Date();
    const diffMs = expiresAt.getTime() - now.getTime();
    if (diffMs <= 0) return 'Expired';
    const hours = Math.floor(diffMs / (1000 * 60 * 60));
    const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
    if (hours > 0) return `${hours}h ${minutes}m left`;
    return `${minutes}m left`;
  };

  const handleLoadMore = () => {
    if (!isLoadingMore && hasMore) fetchRooms(true, cursor);
  };

  return (
    <div className="min-h-screen bg-background pb-24 max-w-2xl mx-auto w-full">
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[600px] bg-neon-purple/10 rounded-full blur-[120px]" />
        <div className="absolute bottom-0 right-0 w-[400px] h-[400px] bg-neon-pink/10 rounded-full blur-[100px]" />
      </div>

      <header className="sticky top-0 z-30 glass border-b border-border/50">
        <div className="flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <button onClick={() => navigate('/feed')} aria-label="Back to feed" className="p-2 -ml-2">
              <ArrowLeft className="w-5 h-5 text-muted-foreground" />
            </button>
            <MessageSquare className="w-6 h-6 text-neon-purple" />
            <div>
              <h1 className="text-lg font-bold gradient-text">Hot Tea Rooms</h1>
              <p className="text-xs text-muted-foreground">Live discussions on trending posts</p>
            </div>
          </div>
          <button
            onClick={() => setShowExpired(!showExpired)}
            className={`text-xs px-3 py-1.5 rounded-full transition-colors ${
              showExpired
                ? 'bg-muted text-foreground'
                : 'bg-muted/50 text-muted-foreground hover:bg-muted'
            }`}
          >
            {showExpired ? 'Hide expired' : 'Show expired'}
          </button>
        </div>
      </header>

      <div className="px-4 py-6 space-y-4">
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          </div>
        ) : rooms.length === 0 ? (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="text-center py-12">
            <div className="w-20 h-20 rounded-full bg-muted/50 flex items-center justify-center mx-auto mb-4">
              <MessageSquare className="w-10 h-10 text-muted-foreground" />
            </div>
            <p className="text-foreground font-semibold text-lg mb-2">No live tea in your circle right now</p>
            <p className="text-muted-foreground text-sm max-w-xs mx-auto">
              Check the Public Feed for hot posts! Rooms are created when posts get 🔥🔥🔥
            </p>
          </motion.div>
        ) : (
          <AnimatePresence>
            {rooms.map((room, index) => {
              const isExpired = !room.is_active;
              const timeRemaining = room.is_active ? getTimeRemaining(room.last_activity_at) : null;
              const isUrgent = timeRemaining && !timeRemaining.includes('h') && timeRemaining !== 'Expired';

              return (
                <motion.div
                  key={room.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.05 }}
                  onClick={() => !isExpired && navigate(`/room/${room.id}`)}
                  onKeyDown={(e) => {
                    if (isExpired) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      navigate(`/room/${room.id}`);
                    }
                  }}
                  role={isExpired ? undefined : 'link'}
                  tabIndex={isExpired ? -1 : 0}
                  aria-disabled={isExpired || undefined}
                  className={`relative px-3 py-3 rounded-2xl transition-all group ${
                    isExpired
                      ? 'opacity-60 cursor-default'
                      : 'hover:bg-muted/40 active:bg-muted/60 cursor-pointer'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    {/* WhatsApp-style group avatar */}
                    <div className="relative shrink-0">
                      {room.creator_avatar ? (
                        <img
                          src={room.creator_avatar}
                          alt={room.creator_nickname || room.title}
                          loading="lazy"
                          className="w-14 h-14 rounded-full object-cover border border-border/50"
                        />
                      ) : (
                        <div className={`w-14 h-14 rounded-full flex items-center justify-center bg-gradient-to-br ${roomGradient(room.id)} border border-border/50`}>
                          <span className="text-base font-bold text-white drop-shadow-sm">
                            {roomInitials(room.title)}
                          </span>
                        </div>
                      )}
                      {/* Group badge overlay (like WhatsApp group icon) */}
                      <div className={`absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full flex items-center justify-center border-2 border-background ${
                        isExpired ? 'bg-muted' : 'bg-primary'
                      }`}>
                        <Users className="w-3 h-3 text-white" />
                      </div>
                    </div>

                    {/* Title + preview line */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className={`font-semibold truncate ${
                          isExpired ? 'text-muted-foreground line-through' : 'text-foreground'
                        }`}>
                          {room.title}
                        </h3>
                        {room.post_visibility === 'private' ? (
                          <Lock className="w-3.5 h-3.5 text-neon-green shrink-0" />
                        ) : (
                          <Globe className="w-3.5 h-3.5 text-primary shrink-0" />
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-0.5 text-xs text-muted-foreground truncate">
                        {room.creator_nickname && (
                          <span className="truncate max-w-[100px]">by {room.creator_nickname}</span>
                        )}
                        <span className="flex items-center gap-1 shrink-0">
                          <Users className="w-3 h-3" />
                          {room.message_count}
                        </span>
                        <span className="flex items-center gap-1 shrink-0">
                          <Flame className="w-3 h-3 text-destructive" />
                          {room.fire_count}
                        </span>
                      </div>
                    </div>

                    {/* Right column: time + status */}
                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <span className="text-[11px] text-muted-foreground whitespace-nowrap">
                        {formatTime(room.last_activity_at || room.created_at)}
                      </span>
                      {isExpired ? (
                        <span className="text-[10px] font-medium text-muted-foreground bg-muted px-2 py-0.5 rounded-full">
                          Expired
                        </span>
                      ) : timeRemaining ? (
                        <span className={`flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full whitespace-nowrap ${
                          isUrgent
                            ? 'text-destructive bg-destructive/10 animate-pulse'
                            : 'text-muted-foreground bg-muted/60'
                        }`}>
                          <Timer className="w-2.5 h-2.5" />
                          {timeRemaining}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        )}

        {hasMore && !isLoading && rooms.length > 0 && (
          <div className="flex justify-center py-4">
            <Button variant="outline" onClick={handleLoadMore} disabled={isLoadingMore} className="px-6">
              {isLoadingMore ? (
                <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
              ) : 'Load more'}
            </Button>
          </div>
        )}

        {!hasMore && rooms.length > 0 && (
          <div className="flex items-center justify-center gap-3 py-6">
            <div className="h-px w-8 bg-gradient-to-r from-transparent to-border" />
            <p className="text-muted-foreground text-xs uppercase tracking-wider">You've seen all rooms</p>
            <div className="h-px w-8 bg-gradient-to-l from-transparent to-border" />
          </div>
        )}
      </div>

      <BottomNav activeItem={activeNav} onItemClick={handleNavClick} />
    </div>
  );
};

export default Rooms;
