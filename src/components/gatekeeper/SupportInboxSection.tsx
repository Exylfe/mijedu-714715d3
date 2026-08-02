import { useEffect, useRef, useState } from 'react';
import { Loader2, Send, MessageCircle, ShieldCheck, User as UserIcon } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { uniqueChannelName, safeRemoveChannel } from '@/lib/realtime';

interface Thread {
  id: string;
  user_id: string;
  admin_id?: string | null;
  subject: string | null;
  status: string;
  last_message_at: string;
  created_at: string;
  unread_for_admin?: boolean;
  nickname?: string;
  tribe?: string | null;
}

interface Attachment {
  name: string;
  path: string;
  size: number;
  mime: string;
}

interface Message {
  id: string;
  thread_id: string;
  sender_id: string;
  sender_role: string;
  content: string;
  created_at: string;
  attachments?: Attachment[] | null;
}

const SupportInboxSection = () => {
  const { user } = useAuth();
  const [threads, setThreads] = useState<Thread[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Load threads + enrich with profile names
  const loadThreads = async () => {
    const { data, error } = await supabase
      .from('support_threads')
      .select('id, user_id, admin_id, subject, status, last_message_at, unread_for_admin')
      .order('last_message_at', { ascending: false })
      .limit(200);

    if (error) {
      console.error('threads load failed', error);
      return;
    }
    if (!data) return;

    const userIds = Array.from(new Set(data.map((t) => t.user_id)));
    const { data: profs } = await supabase
      .from('profiles')
      .select('user_id, nickname, tribe')
      .in('user_id', userIds);

    const profMap = new Map((profs || []).map((p) => [p.user_id, p]));
    const enriched = data.map((t) => ({
      ...t,
      nickname: profMap.get(t.user_id)?.nickname || 'Student',
      tribe: profMap.get(t.user_id)?.tribe || null,
    }));
    setThreads(enriched as Thread[]);
    setLoading(false);
  };

  useEffect(() => {
    let cancelled = false;
    
    loadThreads();
    
    let channel: ReturnType<typeof supabase.channel> | null = null;
    try {
      channel = supabase
        .channel(uniqueChannelName(`gatekeeper-support-${activeId || 'all'}`))
        .on('postgres_changes', { event: '*', schema: 'public', table: 'support_threads' }, () => {
          if (cancelled) return;
          loadThreads();
        })
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'support_messages' }, (payload) => {
          if (cancelled) return;

          const msg = payload.new as Message;
          if (msg.thread_id === activeId) {
            setMessages((prev) =>
              prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]
            );
          }
          loadThreads();
        })
        .subscribe();
    } catch (err) {
      console.warn('[gatekeeper-support] subscribe failed', err);
    }

    return () => {
      cancelled = true;
      safeRemoveChannel(channel);
    };
  }, [activeId]);

  // Load messages for active thread + mark read
  useEffect(() => {
    if (!activeId) return;
    (async () => {
      const { data } = await supabase
        .from('support_messages')
        .select('id, thread_id, sender_role, content, created_at, attachments')
        .eq('thread_id', activeId)
        .order('created_at', { ascending: true });
      if (data) setMessages(data as unknown as Message[]);
      await (supabase as any)
        .from('support_threads')
        .update({ unread_for_admin: false })
        .eq('id', activeId);
    })();
  }, [activeId]);

  const openAttachment = async (path: string) => {
    const { data, error } = await supabase.storage
      .from('support-attachments')
      .createSignedUrl(path, 60 * 10);
    if (error || !data?.signedUrl) {
      toast.error('Could not open file');
      return;
    }
    window.open(data.signedUrl, '_blank');
  };

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages]);

  const handleReply = async () => {
    const trimmed = input.trim();
    if (!trimmed || !user || !activeId || sending) return;
    setSending(true);
    try {
      const receiverId = activeThread?.user_id ?? null;
      const { error } = await supabase.from('support_messages').insert({
        thread_id: activeId,
        sender_id: user.id,
        sender_role: 'admin',
        receiver_id: receiverId,
        content: trimmed,
      } as any);
      if (error) throw error;

      // Claim the thread for this admin so future messages route 1-on-1
      if (activeThread && !activeThread.admin_id) {
        await (supabase as any)
          .from('support_threads')
          .update({ admin_id: user.id })
          .eq('id', activeId);
      }

      setInput('');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to send');
    } finally {
      setSending(false);
    }
  };

  const activeThread = threads.find((t) => t.id === activeId);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-4 lg:h-[calc(100vh-12rem)]">
      {/* Thread list */}
      <aside className={cn(
        'rounded-2xl border border-border/40 bg-card overflow-hidden',
        activeId && 'hidden lg:block'
      )}>
        <div className="p-3 border-b border-border/30 flex items-center gap-2">
          <MessageCircle className="w-4 h-4 text-primary" />
          <h3 className="font-semibold text-sm">Inbox</h3>
          <span className="ml-auto text-xs text-muted-foreground">{threads.length}</span>
        </div>
        <div className="overflow-y-auto lg:h-[calc(100%-3rem)]">
          {threads.length === 0 ? (
            <p className="text-xs text-muted-foreground p-6 text-center">No support messages yet.</p>
          ) : (
            threads.map((t) => (
              <button
                key={t.id}
                onClick={() => setActiveId(t.id)}
                className={cn(
                  'w-full text-left px-4 py-3 border-b border-border/20 hover:bg-muted/40 transition-colors min-h-[44px]',
                  activeId === t.id && 'bg-gradient-to-r from-primary/10 to-secondary/5'
                )}
              >
                <div className="flex items-center gap-2 mb-0.5">
                  {t.unread_for_admin && (
                    <span className="w-2 h-2 rounded-full bg-primary shrink-0" />
                  )}
                  <UserIcon className="w-3.5 h-3.5 text-muted-foreground" />
                  <p className={cn(
                    'text-sm truncate flex-1',
                    t.unread_for_admin ? 'font-bold text-foreground' : 'font-medium text-foreground'
                  )}>{t.nickname}</p>
                  <span className="text-[10px] text-muted-foreground">
                    {new Date(t.last_message_at).toLocaleDateString()}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground truncate">{t.subject || 'New conversation'}</p>
                {t.tribe && (
                  <p className="text-[10px] text-primary/70 mt-0.5">{t.tribe}</p>
                )}
              </button>
            ))
          )}
        </div>
      </aside>

      {/* Conversation */}
      <section className={cn(
        'rounded-2xl border border-border/40 bg-card flex flex-col overflow-hidden',
        !activeId && 'hidden lg:flex'
      )}>
        {!activeThread ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <MessageCircle className="w-10 h-10 text-muted-foreground/40 mb-3" />
            <p className="text-sm text-muted-foreground">Select a conversation to reply.</p>
          </div>
        ) : (
          <>
            <div className="px-4 py-3 border-b border-border/30 flex items-center gap-3">
              <button
                onClick={() => setActiveId(null)}
                className="lg:hidden text-xs text-primary"
              >
                ← Back
              </button>
              <div className="flex-1">
                <p className="font-semibold text-sm text-foreground">{activeThread.nickname}</p>
                <p className="text-[11px] text-muted-foreground">{activeThread.tribe || 'Student'}</p>
              </div>
            </div>
            <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3 min-h-[300px] lg:min-h-0">
              {messages.map((m) => {
                const isAdmin = m.sender_role === 'admin';
                const atts = (m.attachments || []) as Attachment[];
                return (
                  <div key={m.id} className={`flex ${isAdmin ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={cn(
                        'max-w-[80%] px-4 py-2.5 rounded-2xl text-sm whitespace-pre-wrap break-words',
                        isAdmin
                          ? 'bg-gradient-to-br from-primary to-secondary text-primary-foreground rounded-br-sm'
                          : 'bg-muted text-foreground rounded-bl-sm'
                      )}
                    >
                      {isAdmin && (
                        <p className="text-[10px] font-semibold mb-0.5 flex items-center gap-1 opacity-90">
                          <ShieldCheck className="w-3 h-3" /> Admin
                        </p>
                      )}
                      {m.content}
                      {atts.length > 0 && (
                        <div className="mt-2 space-y-1">
                          {atts.map((a, i) => (
                            <button
                              key={i}
                              onClick={() => openAttachment(a.path)}
                              className={cn(
                                'flex items-center gap-2 text-xs px-2 py-1.5 rounded-lg w-full text-left',
                                isAdmin ? 'bg-white/15 hover:bg-white/25' : 'bg-background/60 hover:bg-background'
                              )}
                            >
                              <span className="truncate flex-1">📎 {a.name}</span>
                              <span className="opacity-70">{(a.size / 1024).toFixed(0)}KB</span>
                            </button>
                          ))}
                        </div>
                      )}
                      <p className={`text-[10px] mt-1 opacity-70`}>
                        {new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="border-t border-border/30 p-3 flex items-end gap-2">
              <Textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Reply as admin..."
                rows={1}
                className="resize-none min-h-[44px] max-h-32 rounded-2xl"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleReply();
                  }
                }}
              />
              <Button
                onClick={handleReply}
                disabled={!input.trim() || sending}
                size="icon"
                className="min-h-[44px] min-w-[44px] rounded-full bg-gradient-to-br from-primary to-secondary"
              >
                {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </Button>
            </div>
          </>
        )}
      </section>
    </div>
  );
};

export default SupportInboxSection;
