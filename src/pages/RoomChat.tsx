import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  MessageSquare, Send, ArrowLeft, Lock, Globe, Timer, Check, CheckCheck, AlertCircle, Loader2,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import BottomNav from '@/components/BottomNav';
import { notify } from '@/lib/notifications';
import {
  uniqueChannelName,
  safeRemoveChannel,
  makeStatusHandler,
} from '@/lib/realtime';
import { avatarGradient, publicInitials, publicHandle } from '@/lib/publicIdentity';

type MessageStatus = 'sending' | 'sent' | 'delivered' | 'failed';

interface Message {
  id: string;          // server id, or temp-<uuid>
  tempId?: string;     // matches server echo back to optimistic row
  content: string;
  created_at: string;
  user_id: string;
  status?: MessageStatus;
  nickname?: string;
  tribe?: string;
}

interface RoomDetails {
  id: string;
  title: string;
  tribe: string | null;
  is_active: boolean;
  last_activity_at: string | null;
  post_visibility: string;
  post_tribe: string | null;
}

interface TypingUser {
  user_id: string;
  nickname: string;
  expiresAt: number;
}

const MESSAGE_PAGE_SIZE = 50;
const ROOM_TTL_HOURS = 24;
const TYPING_TIMEOUT_MS = 4000;
const TYPING_THROTTLE_MS = 1500;

const formatTime = (s: string) =>
  new Date(s).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/**
 * Chat avatar — deterministic gradient + nickname initials. Never exposes
 * email or real name.
 */
const ChatAvatar = ({ userId, nickname, size = 32 }: { userId: string; nickname?: string; size?: number }) => (
  <div
    className="rounded-full flex items-center justify-center text-white font-semibold shrink-0 select-none"
    style={{
      width: size,
      height: size,
      background: avatarGradient(userId),
      fontSize: Math.max(10, Math.round(size * 0.4)),
    }}
    aria-hidden
  >
    {publicInitials(nickname)}
  </div>
);

const RoomChat = () => {
  const { roomId } = useParams<{ roomId: string }>();
  const { user, profile, isSuperAdmin, isLoading: authLoading } = useAuth();
  const navigate = useNavigate();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const lastTypingSentRef = useRef(0);
  const typingTimerRef = useRef<number | null>(null);

  const [activeNav, setActiveNav] = useState<'home' | 'discover' | 'chat' | 'market'>('chat');
  const [room, setRoom] = useState<RoomDetails | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [accessDenied, setAccessDenied] = useState(false);
  const [hasOlderMessages, setHasOlderMessages] = useState(true);
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);
  const [oldestCursor, setOldestCursor] = useState<{ created_at: string; id: string } | null>(null);
  const [typingUsers, setTypingUsers] = useState<TypingUser[]>([]);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  const fetchRoomAndMessages = useCallback(async () => {
    if (!roomId || !profile?.tribe) { setIsLoading(false); return; }

    const { data: roomData, error: roomError } = await supabase
      .from('rooms').select('id, title, tribe, post_id, is_active, last_activity_at').eq('id', roomId).single();

    if (roomError || !roomData) { setAccessDenied(true); setIsLoading(false); return; }

    const roomTribe = roomData.tribe;
    if (!isSuperAdmin && roomTribe && roomTribe !== 'global' && roomTribe !== profile.tribe) {
      setAccessDenied(true); setIsLoading(false); return;
    }

    let postVisibility = 'public';
    let postTribe: string | null = null;

    if (roomData.post_id) {
      const { data: postData } = await supabase.from('posts').select('visibility, target_tribe').eq('id', roomData.post_id).single();
      if (postData) { postVisibility = postData.visibility; postTribe = postData.target_tribe; }
    }

    if (postVisibility === 'private' && !isSuperAdmin) {
      if (postTribe !== profile.tribe && roomTribe !== profile.tribe) {
        setAccessDenied(true); setIsLoading(false); return;
      }
    }

    setRoom({
      id: roomData.id,
      title: roomData.title,
      tribe: roomData.tribe,
      is_active: roomData.is_active,
      last_activity_at: roomData.last_activity_at,
      post_visibility: postVisibility,
      post_tribe: postTribe,
    });

    const { data: messagesData } = await supabase
      .from('room_messages')
      .select('id, room_id, user_id, content, created_at')
      .eq('room_id', roomId)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(MESSAGE_PAGE_SIZE);

    if (messagesData && messagesData.length > 0) {
      setHasOlderMessages(messagesData.length === MESSAGE_PAGE_SIZE);
      const oldest = messagesData[messagesData.length - 1];
      setOldestCursor({ created_at: oldest.created_at, id: oldest.id });

      const userIds = [...new Set(messagesData.map((m) => m.user_id))];
      const { data: profiles } = await supabase.from('profiles').select('user_id, nickname, tribe').in('user_id', userIds);
      const profileMap = new Map(profiles?.map((p) => [p.user_id, { nickname: p.nickname, tribe: p.tribe }]));

      setMessages(messagesData.reverse().map((m) => ({
        ...m,
        status: 'delivered' as const,
        nickname: profileMap.get(m.user_id)?.nickname || undefined,
        tribe: profileMap.get(m.user_id)?.tribe || undefined,
      })));
    } else {
      setHasOlderMessages(false);
    }

    setIsLoading(false);
  }, [roomId, profile?.tribe, isSuperAdmin]);

  // ---------- Initial load + Realtime subscription ----------
  useEffect(() => {
    // Wait for confirmed session before subscribing — prevents RLS errors.
    if (!roomId || authLoading || !user?.id) return;

    let cancelled = false;
    fetchRoomAndMessages();

    let channel: ReturnType<typeof supabase.channel> | null = null;
    try {
      channel = supabase
        .channel(uniqueChannelName(`room-chat-${roomId}`))
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'room_messages', filter: `room_id=eq.${roomId}` },
          async (payload) => {
            if (cancelled) return;
            const row = payload.new as { id: string; user_id: string; content: string; created_at: string };

            // Enrich with public identity
            const { data: prof } = await supabase
              .from('profiles')
              .select('nickname, tribe')
              .eq('user_id', row.user_id)
              .maybeSingle();

            const incoming: Message = {
              id: row.id,
              content: row.content,
              created_at: row.created_at,
              user_id: row.user_id,
              status: 'delivered',
              nickname: prof?.nickname || undefined,
              tribe: prof?.tribe || undefined,
            };

            setMessages((prev) => {
              // dedupe by server id
              if (prev.some((m) => m.id === incoming.id)) {
                return prev.map((m) => (m.id === incoming.id ? { ...m, ...incoming } : m));
              }
              // replace matching optimistic row from same user with same content within 30s
              const optimisticIdx = prev.findIndex(
                (m) =>
                  m.id.startsWith('temp-') &&
                  m.user_id === incoming.user_id &&
                  m.content === incoming.content &&
                  Math.abs(new Date(m.created_at).getTime() - new Date(incoming.created_at).getTime()) < 30_000,
              );
              if (optimisticIdx >= 0) {
                const next = prev.slice();
                next[optimisticIdx] = { ...incoming, status: row.user_id === user.id ? 'delivered' : 'delivered' };
                return next;
              }
              return [...prev, incoming];
            });
          },
        )
        .on('broadcast', { event: 'typing' }, (payload: any) => {
          const { user_id, nickname } = payload?.payload || {};
          if (!user_id || user_id === user.id) return;
          setTypingUsers((prev) => {
            const expiresAt = Date.now() + TYPING_TIMEOUT_MS;
            const without = prev.filter((u) => u.user_id !== user_id);
            return [...without, { user_id, nickname: nickname || 'Someone', expiresAt }];
          });
        })
        .subscribe(makeStatusHandler(`room-chat-${roomId}`));

      channelRef.current = channel;
    } catch (err) {
      console.warn('[RoomChat] subscribe failed', err);
      toast.error('Live chat unavailable', { description: 'Pull to refresh to retry.' });
    }

    return () => {
      cancelled = true;
      safeRemoveChannel(channel);
      channelRef.current = null;
    };
  }, [roomId, user?.id, authLoading, fetchRoomAndMessages]);

  // Sweep expired typing entries every second
  useEffect(() => {
    const id = window.setInterval(() => {
      setTypingUsers((prev) => prev.filter((u) => u.expiresAt > Date.now()));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => { scrollToBottom(); }, [messages, scrollToBottom]);

  // Schedule "room expiring" reminder when room data loads
  useEffect(() => {
    if (!room || !room.is_active) return;
    const lastActivity = room.last_activity_at ? new Date(room.last_activity_at) : new Date();
    const expiresAt = new Date(lastActivity.getTime() + ROOM_TTL_HOURS * 60 * 60 * 1000);
    notify.roomExpiring(room.title, room.id, expiresAt);
  }, [room]);

  const loadOlderMessages = useCallback(async () => {
    if (isLoadingOlder || !hasOlderMessages || !roomId) return;
    const cursorSnapshot = oldestCursor;
    if (!cursorSnapshot) return;
    setIsLoadingOlder(true);

    const { data: olderData } = await supabase
      .from('room_messages')
      .select('id, room_id, user_id, content, created_at')
      .eq('room_id', roomId)
      .or(`created_at.lt.${cursorSnapshot.created_at},and(created_at.eq.${cursorSnapshot.created_at},id.lt.${cursorSnapshot.id})`)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(MESSAGE_PAGE_SIZE);

    if (!olderData || olderData.length === 0) {
      setHasOlderMessages(false);
      setIsLoadingOlder(false);
      return;
    }

    setHasOlderMessages(olderData.length === MESSAGE_PAGE_SIZE);
    const oldest = olderData[olderData.length - 1];
    setOldestCursor({ created_at: oldest.created_at, id: oldest.id });

    const userIds = [...new Set(olderData.map((m) => m.user_id))];
    const { data: profiles } = await supabase.from('profiles').select('user_id, nickname, tribe').in('user_id', userIds);
    const profileMap = new Map(profiles?.map((p) => [p.user_id, { nickname: p.nickname, tribe: p.tribe }]));

    const enriched: Message[] = olderData.reverse().map((m) => ({
      ...m,
      status: 'delivered',
      nickname: profileMap.get(m.user_id)?.nickname || undefined,
      tribe: profileMap.get(m.user_id)?.tribe || undefined,
    }));

    setMessages((prev) => [...enriched, ...prev]);
    setIsLoadingOlder(false);
  }, [isLoadingOlder, hasOlderMessages, roomId, oldestCursor]);

  // ---------- Sending (optimistic) ----------
  const sendOnce = async (content: string, tempId: string) => {
    if (!roomId || !profile?.user_id) return;
    const { data, error } = await supabase
      .from('room_messages')
      .insert({ room_id: roomId, user_id: profile.user_id, content })
      .select('id, created_at')
      .single();

    if (error || !data) {
      setMessages((prev) => prev.map((m) => (m.id === tempId ? { ...m, status: 'failed' } : m)));
      toast.error("Couldn't send message", {
        description: 'Tap the message to retry.',
      });
      return;
    }

    // Mark temp as sent; realtime echo will mark delivered.
    setMessages((prev) =>
      prev.map((m) =>
        m.id === tempId
          ? { ...m, id: data.id, created_at: data.created_at, status: 'sent' }
          : m,
      ),
    );
  };

  const handleSendMessage = async () => {
    const text = newMessage.trim();
    if (!text || !profile?.user_id || !roomId || !room?.is_active || isSending) return;
    setIsSending(true);

    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const optimistic: Message = {
      id: tempId,
      tempId,
      content: text,
      created_at: new Date().toISOString(),
      user_id: profile.user_id,
      nickname: profile.nickname,
      tribe: profile.tribe,
      status: 'sending',
    };
    setMessages((prev) => [...prev, optimistic]);
    setNewMessage('');
    requestAnimationFrame(scrollToBottom);

    try {
      await sendOnce(text, tempId);
    } finally {
      setIsSending(false);
    }
  };

  const retryFailed = async (msg: Message) => {
    if (msg.status !== 'failed') return;
    setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, status: 'sending' } : m)));
    await sendOnce(msg.content, msg.id);
  };

  // ---------- Typing broadcast ----------
  const broadcastTyping = useCallback(() => {
    const now = Date.now();
    if (now - lastTypingSentRef.current < TYPING_THROTTLE_MS) return;
    lastTypingSentRef.current = now;
    try {
      channelRef.current?.send({
        type: 'broadcast',
        event: 'typing',
        payload: { user_id: profile?.user_id, nickname: profile?.nickname || 'Student' },
      });
    } catch (err) {
      // non-fatal
      console.warn('[RoomChat] typing broadcast failed', err);
    }
  }, [profile?.user_id, profile?.nickname]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setNewMessage(e.target.value);
    if (e.target.value.length > 0) broadcastTyping();
    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => {
      lastTypingSentRef.current = 0;
    }, TYPING_TIMEOUT_MS);
  };

  // ---------- Helpers ----------
  const handleNavClick = (item: 'home' | 'discover' | 'chat' | 'market') => {
    if (item === 'home') navigate('/feed');
    else if (item === 'discover') navigate('/explore');
    else if (item === 'chat') navigate('/tribe-feed');
    else if (item === 'market') navigate('/market');
    else setActiveNav(item);
  };

  const getTimeRemaining = () => {
    if (!room?.last_activity_at || !room.is_active) return null;
    const expiresAt = new Date(new Date(room.last_activity_at).getTime() + ROOM_TTL_HOURS * 3600 * 1000);
    const diffMs = expiresAt.getTime() - Date.now();
    if (diffMs <= 0) return 'Expired';
    const hours = Math.floor(diffMs / 3_600_000);
    const minutes = Math.floor((diffMs % 3_600_000) / 60_000);
    return hours > 0 ? `${hours}h ${minutes}m left` : `${minutes}m left`;
  };

  // Group consecutive messages by sender within 2 minutes
  const groupedMessages = useMemo(() => {
    return messages.map((m, i) => {
      const prev = messages[i - 1];
      const sameSenderAsPrev =
        prev &&
        prev.user_id === m.user_id &&
        new Date(m.created_at).getTime() - new Date(prev.created_at).getTime() < 2 * 60 * 1000;
      return { ...m, _grouped: !!sameSenderAsPrev };
    });
  }, [messages]);

  const isRoomExpired = room ? !room.is_active : false;
  const timeRemaining = getTimeRemaining();
  const typingLabel = useMemo(() => {
    const live = typingUsers.filter((u) => u.expiresAt > Date.now());
    if (live.length === 0) return null;
    if (live.length === 1) return `${live[0].nickname} is typing…`;
    if (live.length === 2) return `${live[0].nickname} and ${live[1].nickname} are typing…`;
    return `${live.length} people are typing…`;
  }, [typingUsers]);

  if (accessDenied) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6">
        <div className="w-20 h-20 rounded-full bg-destructive/10 flex items-center justify-center mb-4">
          <Lock className="w-10 h-10 text-destructive" />
        </div>
        <h2 className="text-xl font-bold text-foreground mb-2">Access Denied</h2>
        <p className="text-muted-foreground text-center mb-6">This room is private to a specific tribe you're not part of.</p>
        <Button onClick={() => navigate('/rooms')} variant="outline">Back to Rooms</Button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col max-w-2xl mx-auto w-full">
      <header className="sticky top-0 z-30 glass border-b border-border/50">
        <div className="flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <button onClick={() => navigate('/rooms')} className="p-2 -ml-2 min-h-[44px] min-w-[44px] flex items-center justify-center" aria-label="Back">
              <ArrowLeft className="w-5 h-5 text-muted-foreground" />
            </button>
            <MessageSquare className="w-6 h-6 text-primary shrink-0" />
            <div className="flex-1 min-w-0">
              <h1 className="text-lg font-bold gradient-text truncate">{room?.title || 'Loading...'}</h1>
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                {room?.post_visibility === 'private' ? (
                  <>
                    <Lock className="w-3 h-3 text-emerald-500" />
                    <span className="text-emerald-500">{room?.post_tribe || room?.tribe} Only</span>
                  </>
                ) : (
                  <>
                    <Globe className="w-3 h-3" />
                    <span>Public Discussion</span>
                  </>
                )}
                {timeRemaining && !isRoomExpired && (
                  <span className={`flex items-center gap-1 ml-2 ${
                    !timeRemaining.includes('h') ? 'text-destructive' : 'text-muted-foreground'
                  }`}>
                    <Timer className="w-3 h-3" />
                    {timeRemaining}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {isRoomExpired && (
          <div className="bg-muted border-t border-border/50 px-4 py-2 text-center">
            <p className="text-sm text-muted-foreground font-medium">This room has expired. Messages are read-only.</p>
          </div>
        )}
      </header>

      <div className="flex-1 overflow-y-auto px-3 py-4 pb-40">
        {hasOlderMessages && !isLoading && messages.length > 0 && (
          <div className="flex justify-center py-3">
            <Button variant="ghost" size="sm" onClick={loadOlderMessages} disabled={isLoadingOlder} className="text-xs">
              {isLoadingOlder ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Load older messages'}
            </Button>
          </div>
        )}

        {isLoading ? (
          <div className="flex items-center justify-center h-full">
            <Loader2 className="w-8 h-8 text-primary animate-spin" />
          </div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center pt-20">
            <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-4">
              <MessageSquare className="w-8 h-8 text-primary" />
            </div>
            <p className="text-foreground font-medium">
              {isRoomExpired ? 'This room had no messages' : 'Start the conversation!'}
            </p>
            <p className="text-muted-foreground text-sm">
              {isRoomExpired ? 'The room expired before anyone joined' : 'Be the first to drop a message'}
            </p>
          </div>
        ) : (
          <AnimatePresence initial={false}>
            {groupedMessages.map((message) => {
              const isOwn = message.user_id === user?.id;
              const isFailed = message.status === 'failed';
              return (
                <motion.div
                  key={message.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`flex ${isOwn ? 'justify-end' : 'justify-start'} ${message._grouped ? 'mt-0.5' : 'mt-3'}`}
                >
                  {!isOwn && (
                    <div className="mr-2 self-end" style={{ width: 32 }}>
                      {!message._grouped && (
                        <ChatAvatar userId={message.user_id} nickname={message.nickname} />
                      )}
                    </div>
                  )}
                  <div className={`max-w-[78%] ${isOwn ? 'order-1' : ''}`}>
                    {!isOwn && !message._grouped && (
                      <div className="flex items-center gap-2 mb-1 ml-1">
                        <span className="text-primary text-xs font-semibold">{publicHandle(message.nickname)}</span>
                        {message.tribe && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-secondary/15 text-secondary font-medium">
                            {message.tribe}
                          </span>
                        )}
                      </div>
                    )}
                    <button
                      onClick={() => isFailed && retryFailed(message)}
                      disabled={!isFailed}
                      className={`relative px-3.5 py-2 text-left ${isFailed ? 'cursor-pointer' : 'cursor-default'} ${
                        isOwn
                          ? `bg-gradient-to-br from-primary to-secondary text-primary-foreground rounded-2xl ${message._grouped ? 'rounded-br-2xl' : 'rounded-br-md'}`
                          : `bg-muted text-foreground rounded-2xl ${message._grouped ? 'rounded-bl-2xl' : 'rounded-bl-md'}`
                      } ${isFailed ? 'ring-1 ring-destructive/60' : ''}`}
                    >
                      <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{message.content}</p>
                      <div className={`flex items-center gap-1 mt-1 ${isOwn ? 'justify-end' : 'justify-start'}`}>
                        <span className={`text-[10px] ${isOwn ? 'text-primary-foreground/75' : 'text-muted-foreground'}`}>
                          {formatTime(message.created_at)}
                        </span>
                        {isOwn && (
                          <span className="ml-0.5 inline-flex">
                            {message.status === 'sending' && <Loader2 className="w-3 h-3 animate-spin text-primary-foreground/75" />}
                            {message.status === 'sent' && <Check className="w-3 h-3 text-primary-foreground/75" />}
                            {message.status === 'delivered' && <CheckCheck className="w-3 h-3 text-primary-foreground/90" />}
                            {message.status === 'failed' && <AlertCircle className="w-3 h-3 text-destructive" />}
                          </span>
                        )}
                      </div>
                      {isFailed && (
                        <p className="text-[10px] text-destructive mt-1">Failed — tap to retry</p>
                      )}
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Typing indicator */}
      {typingLabel && (
        <div className="fixed bottom-[136px] left-0 right-0 px-4 z-20 pointer-events-none">
          <div className="max-w-lg mx-auto">
            <span className="inline-flex items-center gap-2 text-xs text-muted-foreground bg-muted/80 backdrop-blur-md px-3 py-1.5 rounded-full">
              <span className="flex gap-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground animate-bounce" style={{ animationDelay: '0ms' }} />
                <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground animate-bounce" style={{ animationDelay: '150ms' }} />
                <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground animate-bounce" style={{ animationDelay: '300ms' }} />
              </span>
              {typingLabel}
            </span>
          </div>
        </div>
      )}

      {/* Message input */}
      <div className="fixed bottom-20 left-0 right-0 p-3 glass border-t border-border/50">
        <div className="flex gap-2 max-w-lg mx-auto">
          <Input
            placeholder={isRoomExpired ? 'Room expired — read only' : 'Type a message...'}
            value={newMessage}
            onChange={handleInputChange}
            onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleSendMessage()}
            className="flex-1 bg-background/80 min-h-[44px] rounded-full"
            disabled={isSending || isRoomExpired}
          />
          <Button
            onClick={handleSendMessage}
            disabled={!newMessage.trim() || isSending || isRoomExpired}
            className="min-h-[44px] min-w-[44px] rounded-full bg-gradient-to-br from-primary to-secondary hover:opacity-90"
            aria-label="Send"
          >
            {isSending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </Button>
        </div>
      </div>

      <BottomNav activeItem={activeNav} onItemClick={handleNavClick} />
    </div>
  );
};

export default RoomChat;
