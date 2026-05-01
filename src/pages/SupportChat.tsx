import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Send, ShieldCheck, Loader2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import AdaptiveLogo from '@/components/AdaptiveLogo';

interface SupportMessage {
  id: string;
  thread_id: string;
  sender_id: string;
  sender_role: string;
  content: string;
  created_at: string;
  is_read: boolean;
}

const SupportChat = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [threadId, setThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Find or create the user's thread
  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    (async () => {
      try {
        const { data: existing, error } = await supabase
          .from('support_threads')
          .select('id')
          .eq('user_id', user.id)
          .order('last_message_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (cancelled) return;
        if (error) throw error;

        if (existing?.id) {
          setThreadId(existing.id);
        }
      } catch (err) {
        console.error('Support thread load failed', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => { cancelled = true; };
  }, [user]);

  // Load messages when thread is known
  useEffect(() => {
    if (!threadId) return;
    let cancelled = false;

    (async () => {
      const { data, error } = await supabase
        .from('support_messages')
        .select('*')
        .eq('thread_id', threadId)
        .order('created_at', { ascending: true });

      if (cancelled) return;
      if (!error && data) setMessages(data as SupportMessage[]);
    })();

    const channel = supabase
      .channel(`support-thread-${threadId}-${Date.now()}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'support_messages', filter: `thread_id=eq.${threadId}` },
        (payload) => {
          setMessages((prev) =>
            prev.some((m) => m.id === (payload.new as any).id)
              ? prev
              : [...prev, payload.new as SupportMessage]
          );
        }
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [threadId]);

  // Auto-scroll
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages]);

  const handleSend = async () => {
    const trimmed = input.trim();
    if (!trimmed || !user || sending) return;

    setSending(true);
    try {
      let activeThreadId = threadId;
      if (!activeThreadId) {
        const { data: created, error: createErr } = await supabase
          .from('support_threads')
          .insert({ user_id: user.id, subject: trimmed.slice(0, 60) })
          .select('id')
          .single();
        if (createErr) throw createErr;
        activeThreadId = created.id;
        setThreadId(activeThreadId);
      }

      const { error: msgErr } = await supabase.from('support_messages').insert({
        thread_id: activeThreadId,
        sender_id: user.id,
        sender_role: 'user',
        content: trimmed,
      });
      if (msgErr) throw msgErr;

      setInput('');
    } catch (err: any) {
      console.error('Support send failed', err);
      toast.error(err?.message || 'Failed to send message');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col" style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
      <header
        className="sticky top-0 z-30 bg-background/90 backdrop-blur-xl border-b border-border/30"
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      >
        <div className="h-1 bg-gradient-to-r from-primary to-secondary" />
        <div className="flex items-center gap-3 px-4 py-3">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)} className="min-h-[44px] min-w-[44px]">
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <AdaptiveLogo size="w-10 h-10" />
          <div className="flex-1">
            <h1 className="text-base font-bold text-foreground flex items-center gap-1.5">
              Mijedu Support
              <ShieldCheck className="w-4 h-4 text-primary" />
            </h1>
            <p className="text-[11px] text-muted-foreground">We typically reply within 24 hours</p>
          </div>
        </div>
      </header>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-6 lg:max-w-3xl lg:mx-auto lg:w-full">
        {loading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
          </div>
        ) : messages.length === 0 ? (
          <div className="text-center py-16">
            <div className="w-16 h-16 mx-auto rounded-full bg-gradient-to-br from-primary/20 to-secondary/20 flex items-center justify-center mb-4">
              <ShieldCheck className="w-8 h-8 text-primary" />
            </div>
            <h2 className="text-lg font-semibold text-foreground mb-2">How can we help?</h2>
            <p className="text-sm text-muted-foreground max-w-sm mx-auto">
              Send a message to the Mijedu admin team. Reports, questions, and feedback all welcome.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {messages.map((m) => {
              const isMine = m.sender_id === user?.id;
              return (
                <div key={m.id} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[80%] px-4 py-2.5 rounded-2xl text-sm whitespace-pre-wrap break-words ${
                      isMine
                        ? 'bg-gradient-to-br from-primary to-secondary text-primary-foreground rounded-br-sm'
                        : 'bg-muted text-foreground rounded-bl-sm'
                    }`}
                  >
                    {!isMine && (
                      <p className="text-[10px] font-semibold text-primary mb-0.5 flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3" /> Admin
                      </p>
                    )}
                    {m.content}
                    <p className={`text-[10px] mt-1 opacity-70 ${isMine ? 'text-primary-foreground' : 'text-muted-foreground'}`}>
                      {new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div
        className="sticky bottom-0 bg-background/95 backdrop-blur-xl border-t border-border/30 px-3 py-3 lg:max-w-3xl lg:mx-auto lg:w-full"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 0.75rem)' }}
      >
        <div className="flex items-end gap-2">
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Message Mijedu Support..."
            rows={1}
            className="resize-none min-h-[44px] max-h-32 rounded-2xl"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
          />
          <Button
            onClick={handleSend}
            disabled={!input.trim() || sending}
            size="icon"
            className="min-h-[44px] min-w-[44px] rounded-full bg-gradient-to-br from-primary to-secondary"
          >
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </Button>
        </div>
      </div>
    </div>
  );
};

export default SupportChat;
