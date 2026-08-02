import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Send, ShieldCheck, Loader2, Paperclip, FileText, X } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import AdaptiveLogo from '@/components/AdaptiveLogo';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ACCEPT_ATTACHMENTS } from '@/lib/uploadAccept';
import { uniqueChannelName, safeRemoveChannel } from '@/lib/realtime';

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10MB
const ALLOWED = /^(image\/|application\/pdf|application\/msword|application\/vnd\.|text\/)/;

interface Attachment {
  name: string;
  path: string;
  size: number;
  mime: string;
}

interface SupportMessage {
  id: string;
  thread_id: string;
  sender_id: string;
  sender_role: string;
  content: string;
  created_at: string;
  is_read: boolean;
  attachments?: Attachment[] | null;
}

interface AdminProfile {
  user_id: string;
  nickname: string;
  avatar_url: string | null;
}

const SupportChat = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { adminId } = useParams<{ adminId?: string }>();
  const [threadId, setThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [input, setInput] = useState('');
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [admin, setAdmin] = useState<AdminProfile | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load admin profile if targeting one
  useEffect(() => {
    if (!adminId) { setAdmin(null); return; }
    (async () => {
      const { data } = await supabase
        .from('profiles')
        .select('user_id, nickname, avatar_url')
        .eq('user_id', adminId)
        .maybeSingle();
      if (data) setAdmin(data as AdminProfile);
    })();
  }, [adminId]);

  // Find or wait to create thread
  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    (async () => {
      try {
        let q: any = supabase
          .from('support_threads')
          .select('id')
          .eq('user_id', user.id);
        if (adminId) {
          q = q.eq('admin_id', adminId);
        } else {
          q = q.is('admin_id', null);
        }
        q = q.order('last_message_at', { ascending: false }).limit(1).maybeSingle();

        const { data: existing, error } = await q;
        if (cancelled) return;
        if (error) throw error;
        if (existing?.id) setThreadId(existing.id);
      } catch (err) {
        console.error('Support thread load failed', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => { cancelled = true; };
  }, [user, adminId]);

  // Load messages + realtime
  useEffect(() => {
    if (!threadId) return;
    let cancelled = false;

    (async () => {
      const { data } = await supabase
        .from('support_messages')
        .select('id, thread_id, sender_id, sender_role, content, created_at, is_read, attachments')
        .eq('thread_id', threadId)
        .order('created_at', { ascending: true });
      if (!cancelled && data) setMessages(data as any as SupportMessage[]);
      // Mark thread read for user
      await (supabase as any)
        .from('support_threads')
        .update({ unread_for_user: false })
        .eq('id', threadId);
    })();

    const channel = supabase
      .channel(uniqueChannelName(`support-thread-${threadId}`))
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
      safeRemoveChannel(channel);
    };
  }, [threadId]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages]);

  const validateFiles = (files: File[]): File[] => {
    const valid: File[] = [];
    for (const f of files) {
      if (f.size > MAX_FILE_BYTES) {
        toast.error(`${f.name} is larger than 10MB`);
        continue;
      }
      if (!ALLOWED.test(f.type)) {
        toast.error(`${f.name}: file type not allowed`);
        continue;
      }
      valid.push(f);
    }
    return valid;
  };

  const handlePickFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files || []);
    const valid = validateFiles(list);
    setPendingFiles((prev) => [...prev, ...valid].slice(0, 5));
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const ensureThread = async (): Promise<string> => {
    if (threadId) return threadId;
    const subject = (input.trim() || pendingFiles[0]?.name || 'Support request').slice(0, 60);
    const insertPayload: any = { user_id: user!.id, subject };
    if (adminId) insertPayload.admin_id = adminId;
    const { data: created, error } = await supabase
      .from('support_threads')
      .insert(insertPayload)
      .select('id')
      .single();
    if (error) throw error;
    setThreadId(created.id);
    return created.id;
  };

  const uploadAttachments = async (tid: string): Promise<Attachment[]> => {
    const out: Attachment[] = [];
    for (const file of pendingFiles) {
      const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const path = `${tid}/${Date.now()}-${safe}`;
      const { error } = await supabase.storage
        .from('support-attachments')
        .upload(path, file, { contentType: file.type, upsert: false });
      if (error) {
        toast.error(`Upload failed for ${file.name}`);
        continue;
      }
      out.push({ name: file.name, path, size: file.size, mime: file.type });
    }
    return out;
  };

  const handleSend = async () => {
    const trimmed = input.trim();
    if ((!trimmed && pendingFiles.length === 0) || !user || sending) return;

    setSending(true);
    try {
      const tid = await ensureThread();
      const uploaded = pendingFiles.length > 0 ? await uploadAttachments(tid) : [];

      const { error: msgErr } = await supabase.from('support_messages').insert({
        thread_id: tid,
        sender_id: user.id,
        sender_role: 'user',
        receiver_id: adminId ?? null,
        content: trimmed || (uploaded.length > 0 ? '📎 Attachment' : ''),
        attachments: uploaded as any,
      } as any);
      if (msgErr) throw msgErr;

      setInput('');
      setPendingFiles([]);
    } catch (err: any) {
      console.error('Support send failed', err);
      toast.error(err?.message || 'Failed to send message');
    } finally {
      setSending(false);
    }
  };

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

  const headerTitle = admin ? admin.nickname : 'Mijedu Support';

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
          {admin ? (
            <Avatar className="w-10 h-10">
              {admin.avatar_url && <AvatarImage src={admin.avatar_url} alt={admin.nickname} />}
              <AvatarFallback className="bg-gradient-to-br from-primary to-secondary text-primary-foreground font-bold">
                {admin.nickname?.[0]?.toUpperCase() || 'A'}
              </AvatarFallback>
            </Avatar>
          ) : (
            <AdaptiveLogo size="w-10 h-10" />
          )}
          <div className="flex-1 min-w-0">
            <h1 className="text-base font-bold text-foreground flex items-center gap-1.5 truncate">
              {headerTitle}
              <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
            </h1>
            <p className="text-[11px] text-muted-foreground">Direct line to admin team</p>
          </div>
        </div>
        <div className="px-3 py-2 bg-[hsl(var(--brand-orange))]/10 border-b border-[hsl(var(--brand-orange))]/20 text-center">
          <p className="text-[11px] font-medium text-[hsl(var(--brand-orange))]">
            🔒 Secure Channel: Private conversation with MIJEDU Support.
          </p>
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
            <h2 className="text-lg font-semibold text-foreground mb-2">Start the conversation</h2>
            <p className="text-sm text-muted-foreground max-w-sm mx-auto">
              Send a message{admin ? ` to ${admin.nickname}` : ' to the Mijedu admin team'}. You can also attach documents (PDF, images, up to 10MB).
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {messages.map((m) => {
              const isMine = m.sender_id === user?.id;
              const atts = (m.attachments || []) as Attachment[];
              return (
                <div key={m.id} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[80%] px-4 py-2.5 rounded-2xl text-sm whitespace-pre-wrap break-words ${
                      isMine
                        ? 'bg-[hsl(var(--brand-orange))] text-white rounded-br-sm'
                        : 'bg-muted text-foreground rounded-bl-sm'
                    }`}
                  >
                    {!isMine && (
                      <p className="text-[10px] font-semibold text-primary mb-0.5 flex items-center gap-1">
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
                            className={`flex items-center gap-2 text-xs px-2 py-1.5 rounded-lg w-full text-left ${
                              isMine ? 'bg-white/15 hover:bg-white/25' : 'bg-background/60 hover:bg-background'
                            }`}
                          >
                            <FileText className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate flex-1">{a.name}</span>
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
        )}
      </div>

      <div
        className="sticky bottom-0 bg-background/95 backdrop-blur-xl border-t border-border/30 px-3 py-3 lg:max-w-3xl lg:mx-auto lg:w-full"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 0.75rem)' }}
      >
        {pendingFiles.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-2">
            {pendingFiles.map((f, i) => (
              <div key={i} className="flex items-center gap-1.5 text-xs bg-muted px-2 py-1 rounded-lg">
                <FileText className="w-3 h-3" />
                <span className="max-w-[140px] truncate">{f.name}</span>
                <button
                  onClick={() => setPendingFiles((prev) => prev.filter((_, j) => j !== i))}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="flex items-end gap-2">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={ACCEPT_ATTACHMENTS}
            className="hidden"
            onChange={handlePickFiles}
          />
          <Button
            onClick={() => fileInputRef.current?.click()}
            variant="ghost"
            size="icon"
            className="min-h-[44px] min-w-[44px] rounded-full"
            type="button"
          >
            <Paperclip className="w-5 h-5" />
          </Button>
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={admin ? `Message ${admin.nickname}...` : 'Message Mijedu Support...'}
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
            disabled={(!input.trim() && pendingFiles.length === 0) || sending}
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
