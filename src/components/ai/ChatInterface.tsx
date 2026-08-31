import { useState, useRef, useEffect, useCallback } from 'react';
import ReactMarkdown from 'react-markdown';
import { Send, Square, BookOpen, MessageCircle, Trash2, Bot, Sparkles, Paperclip, X, Loader2, Plus, History, Pencil, Check } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { toast } from 'sonner';
import { useAIChat, ChatMessage } from '@/hooks/useAIChat';
import { Course } from '@/hooks/useCourses';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';

interface ChatInterfaceProps {
  courses: Course[];
}

interface SavedChat {
  id: string;
  title: string;
  updated_at: string;
}

const MAX_FILE_BYTES = 10 * 1024 * 1024;
import { ACCEPT_ATTACHMENTS } from '@/lib/uploadAccept';

const ACCEPT = ACCEPT_ATTACHMENTS;

const titleFromMessage = (text: string) => {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').slice(0, 8).join(' ');
  return words.length > 60 ? words.slice(0, 60) + '…' : (words || 'New chat');
};

const ChatInterface = ({ courses }: ChatInterfaceProps) => {
  const [input, setInput] = useState('');
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [attached, setAttached] = useState<{ text: string; name: string } | null>(null);
  const [extracting, setExtracting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { messages, isStreaming, sendMessage, stopStreaming, setMessages, dailyRemaining } = useAIChat();
  const scrollRef = useRef<HTMLDivElement>(null);

  // Persistent chat history
  const [savedChats, setSavedChats] = useState<SavedChat[]>([]);
  const [currentChatId, setCurrentChatId] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const persistedCountRef = useRef(0);
  const creatingRef = useRef(false);

  useEffect(() => { scrollRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  // Load saved general chats
  const loadSavedChats = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { data } = await supabase
      .from('chats')
      .select('id,title,updated_at')
      .eq('user_id', user.id)
      .eq('type', 'general')
      .order('updated_at', { ascending: false })
      .limit(50);
    setSavedChats(data || []);
  }, []);

  useEffect(() => { loadSavedChats(); }, [loadSavedChats]);

  // Persist new messages whenever a streamed turn completes
  useEffect(() => {
    if (isStreaming) return;
    if (messages.length <= persistedCountRef.current) return;
    if (creatingRef.current) return;

    const newMsgs = messages.slice(persistedCountRef.current);
    // Only persist when latest turn ended with an assistant reply
    if (newMsgs.length < 2 || newMsgs[newMsgs.length - 1].role !== 'assistant') return;

    creatingRef.current = true;
    (async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        let chatId = currentChatId;
        if (!chatId) {
          const firstUser = newMsgs.find(m => m.role === 'user');
          const title = titleFromMessage(firstUser?.content || 'New chat');
          const { data: created, error } = await supabase
            .from('chats')
            .insert({ user_id: user.id, type: 'general', title })
            .select('id,title,updated_at')
            .single();
          if (error) throw error;
          chatId = created.id;
          setCurrentChatId(chatId);
          setSavedChats(prev => [created as SavedChat, ...prev]);
        } else {
          // bump updated_at
          await supabase.from('chats').update({ updated_at: new Date().toISOString() }).eq('id', chatId);
        }

        const rows = newMsgs.map(m => ({
          chat_id: chatId!,
          sender: m.role === 'user' ? 'user' as const : 'ai' as const,
          content: m.content,
        }));
        const { error: msgErr } = await supabase.from('chat_messages').insert(rows);
        if (msgErr) throw msgErr;

        persistedCountRef.current = messages.length;
      } catch (e) {
        console.error('Persist chat failed', e);
      } finally {
        creatingRef.current = false;
      }
    })();
  }, [isStreaming, messages, currentChatId]);

  const newChat = () => {
    setMessages([]);
    setCurrentChatId(null);
    persistedCountRef.current = 0;
    setHistoryOpen(false);
  };

  const loadChat = async (id: string) => {
    setHistoryOpen(false);
    const { data, error } = await supabase
      .from('chat_messages')
      .select('sender,content')
      .eq('chat_id', id)
      .order('created_at', { ascending: true });
    if (error) { toast.error('Could not load chat'); return; }
    const restored: ChatMessage[] = (data || []).map(r => ({
      role: r.sender === 'user' ? 'user' : 'assistant',
      content: r.content,
    }));
    setMessages(restored);
    setCurrentChatId(id);
    persistedCountRef.current = restored.length;
  };

  const deleteChat = async (id: string) => {
    const { error } = await supabase.from('chats').delete().eq('id', id);
    if (error) { toast.error('Could not delete'); return; }
    setSavedChats(prev => prev.filter(c => c.id !== id));
    if (currentChatId === id) newChat();
    toast.success('Chat deleted');
  };

  const startRename = (c: SavedChat) => {
    setRenamingId(c.id);
    setRenameValue(c.title);
  };
  const commitRename = async () => {
    if (!renamingId) return;
    const title = renameValue.trim() || 'Untitled';
    const { error } = await supabase.from('chats').update({ title }).eq('id', renamingId);
    if (error) { toast.error('Rename failed'); return; }
    setSavedChats(prev => prev.map(c => c.id === renamingId ? { ...c, title } : c));
    setRenamingId(null);
  };

  const handleSend = () => {
    const trimmed = input.trim();
    if (!trimmed || isStreaming || extracting) return;
    setInput('');
    const att = attached;
    setAttached(null);
    sendMessage(trimmed, selectedCourseId, att);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handlePickFile = () => fileInputRef.current?.click();

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > MAX_FILE_BYTES) { toast.error('File too large (max 10MB).'); return; }
    const ext = file.name.toLowerCase().split('.').pop() || '';
    if (!['pdf', 'docx', 'txt', 'md'].includes(ext)) {
      toast.error('Unsupported file. Use PDF, DOCX, TXT or MD.');
      return;
    }

    setExtracting(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Please sign in.');

      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const path = `${user.id}/chat-attachments/${Date.now()}-${safeName}`;
      const { error: upErr } = await supabase.storage.from('post-media').upload(path, file, {
        contentType: file.type || 'application/octet-stream',
        upsert: false,
      });
      if (upErr) throw upErr;
      const { data: pub } = supabase.storage.from('post-media').getPublicUrl(path);

      const { data, error } = await supabase.functions.invoke('extract-document', {
        body: { fileUrl: pub.publicUrl, fileName: file.name },
      });
      if (error) throw error;
      if (!data?.text) throw new Error(data?.error || 'No text extracted');

      setAttached({ text: data.text, name: file.name });
      toast.success(`📎 Ready: ${file.name}${data.truncated ? ' (truncated)' : ''}`);
    } catch (err: any) {
      console.error(err);
      toast.error(err?.message || 'Could not read file');
    } finally {
      setExtracting(false);
    }
  };

  const isTutorMode = !!selectedCourseId;
  const selectedCourse = courses.find(c => c.id === selectedCourseId);

  return (
    <div className="flex flex-col h-full">
      {/* Mode selector bar */}
      <div className="flex items-center gap-2 p-3 border-b border-border bg-card/60 backdrop-blur-sm">
        <Select
          value={selectedCourseId || 'chat'}
          onValueChange={(v) => setSelectedCourseId(v === 'chat' ? null : v)}
        >
          <SelectTrigger className="flex-1 max-w-[260px] h-9 text-xs rounded-lg border-border/50 bg-background/50">
            <SelectValue placeholder="Select mode..." />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="chat">
              <span className="flex items-center gap-2">
                <MessageCircle className="w-3.5 h-3.5 text-primary" />
                General Chat
              </span>
            </SelectItem>
            {courses.map(course => (
              <SelectItem key={course.id} value={course.id}>
                <span className="flex items-center gap-2">
                  <BookOpen className="w-3.5 h-3.5 text-primary" />
                  {course.title}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Saved chats popover */}
        <Popover open={historyOpen} onOpenChange={setHistoryOpen}>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0" title="Saved chats">
              <History className="w-4 h-4" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-72 p-0">
            <div className="p-2 border-b border-border flex items-center justify-between">
              <span className="text-xs font-semibold">Saved chats</span>
              <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={newChat}>
                <Plus className="w-3 h-3 mr-1" /> New
              </Button>
            </div>
            <ScrollArea className="max-h-72">
              {savedChats.length === 0 ? (
                <p className="p-4 text-xs text-muted-foreground text-center">No saved chats yet.</p>
              ) : (
                <ul className="p-1">
                  {savedChats.map(c => (
                    <li key={c.id} className={cn(
                      'group flex items-center gap-1 rounded-md hover:bg-muted/60 px-1',
                      currentChatId === c.id && 'bg-muted'
                    )}>
                      {renamingId === c.id ? (
                        <>
                          <Input
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && commitRename()}
                            className="h-7 text-xs"
                            autoFocus
                          />
                          <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={commitRename}>
                            <Check className="w-3.5 h-3.5" />
                          </Button>
                        </>
                      ) : (
                        <>
                          <button
                            onClick={() => loadChat(c.id)}
                            className="flex-1 min-w-0 text-left text-xs py-2 px-1 truncate"
                            title={c.title}
                          >
                            {c.title}
                          </button>
                          <button
                            onClick={() => startRename(c)}
                            className="opacity-0 group-hover:opacity-100 p-1 text-muted-foreground hover:text-foreground"
                            title="Rename"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => deleteChat(c.id)}
                            className="opacity-0 group-hover:opacity-100 p-1 text-muted-foreground hover:text-destructive"
                            title="Delete"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </ScrollArea>
          </PopoverContent>
        </Popover>

        <Button variant="ghost" size="icon" onClick={newChat} title="New chat" className="h-9 w-9 shrink-0">
          <Plus className="w-4 h-4" />
        </Button>
      </div>

      {/* Tutor mode indicator */}
      <AnimatePresence>
        {isTutorMode && selectedCourse && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="px-3 py-2 text-xs bg-primary/5 text-primary border-b border-border flex items-center gap-2">
              <Sparkles className="w-3 h-3" />
              <span className="font-medium">Tutor mode:</span>
              <span className="truncate">{selectedCourse.title}</span>
              <span className="text-primary/60">({selectedCourse.course_documents?.length || 0} docs)</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Messages area */}
      <ScrollArea className="flex-1 px-4 py-3">
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full text-center py-16 px-6">
            <motion.div
              animate={{ y: [0, -6, 0] }}
              transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
              className="relative mb-5"
            >
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary/20 to-primary/5 border border-primary/20 flex items-center justify-center">
                <Bot className="w-8 h-8 text-primary" />
              </div>
              <div className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-green-500 border-2 border-background" />
            </motion.div>
            <p className="text-sm font-semibold text-foreground">
              {isTutorMode ? `Ask me about "${selectedCourse?.title}"` : 'Ask me anything!'}
            </p>
            <p className="text-xs mt-1.5 text-muted-foreground max-w-[260px]">
              {isTutorMode
                ? "I'll reference your uploaded documents to answer."
                : 'Attach a PDF, DOCX, TXT or MD and I will read it for you.'}
            </p>
          </div>
        )}

        <div className="space-y-3">
          <AnimatePresence initial={false}>
            {messages.map((msg, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className={cn('flex gap-2.5', msg.role === 'user' ? 'justify-end' : 'justify-start')}
              >
                {msg.role === 'assistant' && (
                  <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
                    <Bot className="w-4 h-4 text-primary" />
                  </div>
                )}
                <div
                  className={cn(
                    'max-w-[80%] rounded-2xl px-3.5 py-2.5 text-sm',
                    msg.role === 'user'
                      ? 'bg-primary text-primary-foreground rounded-br-md'
                      : 'bg-muted/60 text-foreground rounded-bl-md border border-border/30'
                  )}
                >
                  {msg.role === 'assistant' ? (
                    <div className="prose prose-sm dark:prose-invert max-w-none [&>p]:mb-2 [&>ul]:mb-2 [&>ol]:mb-2 [&>p:last-child]:mb-0">
                      <ReactMarkdown>{msg.content}</ReactMarkdown>
                    </div>
                  ) : (
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                  )}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>

          {isStreaming && messages[messages.length - 1]?.role !== 'assistant' && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4 text-primary" />
              </div>
              <div className="bg-muted/60 rounded-2xl rounded-bl-md px-4 py-3 border border-border/30">
                <div className="flex gap-1.5">
                  {[0, 1, 2].map(i => (
                    <motion.span
                      key={i}
                      className="w-2 h-2 bg-primary/40 rounded-full"
                      animate={{ scale: [1, 1.3, 1], opacity: [0.4, 1, 0.4] }}
                      transition={{ duration: 0.8, repeat: Infinity, delay: i * 0.15 }}
                    />
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </div>
        <div ref={scrollRef} />
      </ScrollArea>

      {/* Attachment chip */}
      {(attached || extracting) && (
        <div className="px-3 pt-2 max-w-lg mx-auto w-full">
          <div className="flex items-center gap-2 text-xs px-3 py-2 rounded-lg bg-primary/5 border border-primary/20">
            {extracting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
                <span className="text-muted-foreground">Reading document…</span>
              </>
            ) : attached ? (
              <>
                <Paperclip className="w-3.5 h-3.5 text-primary" />
                <span className="truncate flex-1 font-medium">{attached.name}</span>
                <button onClick={() => setAttached(null)} className="text-muted-foreground hover:text-destructive">
                  <X className="w-3.5 h-3.5" />
                </button>
              </>
            ) : null}
          </div>
        </div>
      )}

      {/* Input area */}
      <div className="p-3 border-t border-border bg-card/60 backdrop-blur-sm">
        {dailyRemaining !== null && (
          <p className="mb-2 text-center text-[11px] text-muted-foreground">
            {dailyRemaining > 0
              ? `${dailyRemaining} AI Tutor question${dailyRemaining === 1 ? '' : 's'} left today`
              : 'Daily AI Tutor limit reached — resets in 24 hours'}
          </p>
        )}
        <div className="flex gap-2 items-end max-w-lg mx-auto">

          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPT}
            className="hidden"
            onChange={handleFileChange}
          />
          <Button
            size="icon"
            variant="outline"
            onClick={handlePickFile}
            disabled={extracting || isStreaming}
            className="rounded-xl h-[44px] w-[44px] shrink-0"
            title="Attach a document"
          >
            <Paperclip className="w-4 h-4" />
          </Button>
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={attached ? `Ask about ${attached.name}…` : isTutorMode ? `Ask about ${selectedCourse?.title}...` : 'Ask Mijedu AI...'}
            className="min-h-[44px] max-h-[120px] resize-none rounded-xl border-border/50 bg-background/50 text-sm"
            rows={1}
          />
          {isStreaming ? (
            <Button size="icon" variant="destructive" onClick={stopStreaming} className="rounded-xl h-[44px] w-[44px] shrink-0">
              <Square className="w-4 h-4" />
            </Button>
          ) : (
            <Button size="icon" onClick={handleSend} disabled={!input.trim() || extracting} className="rounded-xl h-[44px] w-[44px] shrink-0">
              <Send className="w-4 h-4" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};

export default ChatInterface;
