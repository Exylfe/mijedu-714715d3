import { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card } from '@/components/ui/card';
import { Loader2, BookOpen, Upload, FileText, Send, ArrowLeft, CheckCircle2, AlertCircle, Sparkles, Search, Plus } from 'lucide-react';
import { uniqueChannelName, safeRemoveChannel } from '@/lib/realtime';
import ReactMarkdown from 'react-markdown';
import VerifiedBadge from '@/components/VerifiedBadge';
import { getCached, setCached, detectIntent } from '@/utils/aiCache';
import { fetchWithBackoff } from '@/utils/fetchWithBackoff';
import { ACCEPT_DOCUMENTS } from '@/lib/uploadAccept';

interface LibCourse {
  id: string;
  tribe: string;
  program: string;
  year: number;
  semester: number;
  course_name: string;
  course_code: string | null;
  is_verified?: boolean;
}
interface LibDoc {
  id: string;
  title: string;
  status: string;
  uploaded_by: string;
  created_at: string;
  summary: string | null;
}
interface ChatMsg { role: 'user' | 'assistant'; content: string; }

interface Props {
  initialCourse?: LibCourse | null;
  onCourseAdded?: (course: LibCourse) => void;
  onClearInitial?: () => void;
}

const Librarian = ({ initialCourse, onCourseAdded, onClearInitial }: Props) => {
  const { user } = useAuth();
  const [tribes, setTribes] = useState<{ name: string }[]>([]);
  const [searchCode, setSearchCode] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<LibCourse[] | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ tribe: '', program: '', year: '1', semester: '1', course_name: '', course_code: '' });
  const [creating, setCreating] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);

  const [course, setCourse] = useState<LibCourse | null>(initialCourse || null);
  const [docs, setDocs] = useState<LibDoc[]>([]);
  const [uploading, setUploading] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const chatIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (initialCourse) { setCourse(initialCourse); setMessages([]); chatIdRef.current = null; }
  }, [initialCourse]);

  // Load or create per-course librarian chat history
  useEffect(() => {
    if (!course?.id || !user?.id) return;
    let cancelled = false;
    (async () => {
      const { data: existing } = await supabase
        .from('chats')
        .select('id')
        .eq('user_id', user.id)
        .eq('type', 'librarian')
        .eq('course_id', course.id)
        .maybeSingle();
      if (cancelled) return;
      if (existing?.id) {
        chatIdRef.current = existing.id;
        const { data: msgs } = await supabase
          .from('chat_messages')
          .select('sender,content')
          .eq('chat_id', existing.id)
          .order('created_at', { ascending: true });
        if (cancelled) return;
        setMessages((msgs || []).map(r => ({ role: r.sender === 'user' ? 'user' : 'assistant', content: r.content })));
      } else {
        chatIdRef.current = null;
        setMessages([]);
      }
    })();
    return () => { cancelled = true; };
  }, [course?.id, user?.id]);

  useEffect(() => {
    supabase.from('tribes').select('name').eq('is_visible', true).order('name').then(({ data }) => {
      setTribes(data || []);
    });
  }, []);

  const loadDocs = useCallback(async (courseId: string) => {
    const { data } = await supabase
      .from('library_documents')
      .select('id,title,status,uploaded_by,created_at,summary')
      .eq('course_id', courseId)
      .order('created_at', { ascending: false });
    setDocs((data || []) as LibDoc[]);
  }, []);

  useEffect(() => {
    if (!course?.id || !user?.id) return;
    loadDocs(course.id);
    const ch = supabase
      .channel(uniqueChannelName(`lib-docs-${course.id}`))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'library_documents', filter: `course_id=eq.${course.id}` }, () => loadDocs(course.id))
      .subscribe();
    return () => { safeRemoveChannel(ch); };
  }, [course?.id, user?.id, loadDocs]);

  const searchByCode = async () => {
    const code = searchCode.trim();
    if (!code) { toast.error('Enter a course code'); return; }
    setSearching(true); setResults(null);
    try {
      const { data, error } = await supabase
        .from('library_courses')
        .select('id, tribe, program, year, semester, course_name, course_code, is_verified')
        .ilike('course_code', code)
        .order('created_at', { ascending: false });
      if (error) throw error;
      setResults((data || []) as LibCourse[]);
      if (!data || data.length === 0) {
        setShowCreate(true);
        setForm((f) => ({ ...f, course_code: code }));
      }
    } catch (e: any) {
      toast.error(e.message || 'Search failed');
    } finally { setSearching(false); }
  };

  const addToProjects = async (c: LibCourse) => {
    if (!user) return;
    setAdding(c.id);
    try {
      // Capacity-enforced join (DB trigger blocks if hub is full)
      const { error: hubErr } = await supabase
        .from('hub_members')
        .insert({ user_id: user.id, hub_id: c.id });
      if (hubErr && !hubErr.message.toLowerCase().includes('duplicate')) {
        if (hubErr.message.includes('maximum capacity')) {
          throw new Error('This Hub has reached its maximum capacity limit.');
        }
        throw hubErr;
      }

      const { error } = await supabase
        .from('user_library_courses')
        .insert({ user_id: user.id, course_id: c.id });
      if (error && !error.message.includes('duplicate')) throw error;
      toast.success(`Added "${c.course_name}" to your projects`);
      onCourseAdded?.(c);
    } catch (e: any) {
      toast.error(e.message || 'Could not add');
    } finally { setAdding(null); }
  };

  const createCourse = async () => {
    if (!form.tribe || !form.program || !form.course_name || !form.course_code) {
      toast.error('Fill all fields including course code');
      return;
    }
    setCreating(true);
    try {
      const { data, error } = await supabase.functions.invoke('librarian-courses', {
        body: {
          tribe: form.tribe,
          program: form.program,
          year: Number(form.year),
          semester: Number(form.semester),
          course_name: form.course_name.trim(),
          course_code: form.course_code.trim(),
        },
      });
      if (error || data?.error) throw new Error(error?.message || data?.error);
      await addToProjects(data.course);
    } catch (e: any) {
      toast.error(e.message || 'Could not create');
    } finally {
      setCreating(false);
    }
  };

  const handleUpload = async (file: File) => {
    if (!course || !user) return;
    const allowedTypes = ['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','text/plain','text/markdown'];
    if (!allowedTypes.includes(file.type)) { toast.error('Unsupported file type.'); return; }
    if (file.size > 25 * 1024 * 1024) { toast.error('File must be under 25MB'); return; }
    setUploading(true);
    try {
      const safeName = file.name.replace(/[^a-z0-9._-]/gi, '_');
      const path = `library/${course.id}/${user.id}/${Date.now()}-${safeName}`;
      const { error: upErr } = await supabase.storage.from('course-documents').upload(path, file, { contentType: file.type });
      if (upErr) throw upErr;
      const { data: signed } = await supabase.storage.from('course-documents').createSignedUrl(path, 60 * 30);
      if (!signed?.signedUrl) throw new Error('Could not create signed URL');

      const title = file.name.replace(/\.(pdf|docx?|txt|md)$/i, '');
      const { data, error } = await supabase.functions.invoke('librarian-ingest', {
        body: { course_id: course.id, file_url: signed.signedUrl, title, mime_type: file.type },
      });
      if (error) throw error;
      if (data?.status === 'duplicate') {
        if (data?.existing?.status === 'failed') {
          throw new Error('That document had failed indexing earlier. Please upload it again.');
        }
        toast.info(`Already in the brain: "${data.existing?.title || title}"`);
      } else if (data?.status === 'ready') {
        toast.success(`Indexed ${data.chunks} chunks from "${title}"`);
      } else if (data?.error) {
        throw new Error(data.error);
      }
    } catch (e: any) {
      toast.error(e.message || 'Upload failed');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const send = async () => {
    if (!course || !input.trim() || streaming) return;
    const query = input.trim();
    setInput('');
    setMessages((m) => [...m, { role: 'user', content: query }]);

    // 24h cache hit (scoped per course)
    const cached = getCached(query, `lib:${course.id}`);
    if (cached) {
      setMessages((m) => [...m, { role: 'assistant', content: cached.answer }]);
      return;
    }

    setStreaming(true);
    let acc = '';
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      const resp = await fetchWithBackoff(
        () => fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/librarian-chat`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          },
          body: JSON.stringify({ courseId: course.id, query, history: messages.slice(-6) }),
        }),
        { retries: 3, onRetry: (a) => toast.message(`Retrying… (${a}/3)`) }
      );
      if (!resp.ok) {
        if (resp.status === 429) throw new Error('AI is busy — please try again shortly.');
        if (resp.status === 402) throw new Error('AI credits exhausted.');
        throw new Error('Chat failed');
      }
      const reader = resp.body!.getReader();
      const dec = new TextDecoder();
      let buf = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let nl: number;
        while ((nl = buf.indexOf('\n')) !== -1) {
          let line = buf.slice(0, nl); buf = buf.slice(nl + 1);
          if (line.endsWith('\r')) line = line.slice(0, -1);
          if (!line.startsWith('data: ')) continue;
          const j = line.slice(6).trim();
          if (j === '[DONE]') continue;
          try {
            const p = JSON.parse(j);
            const c = p.choices?.[0]?.delta?.content;
            if (c) {
              acc += c;
              setMessages((m) => {
                const last = m[m.length - 1];
                if (last?.role === 'assistant') return m.map((x, i) => i === m.length - 1 ? { ...x, content: acc } : x);
                return [...m, { role: 'assistant', content: acc }];
              });
            }
          } catch { buf = line + '\n' + buf; break; }
        }
      }
    } catch (e: any) {
      const friendly = e.message?.includes('Chat failed') ? 'The librarian could not answer right now. Please try again in a moment.' : e.message;
      toast.error(friendly || 'Chat error');
    } finally {
      setStreaming(false);
      if (acc && acc.length > 4) {
        setCached(query, acc, `lib:${course.id}`, detectIntent(query));
        // Persist Q&A pair to chat history
        try {
          if (!chatIdRef.current && user?.id) {
            const title = query.split(/\s+/).slice(0, 8).join(' ').slice(0, 60) || course.course_name;
            const { data: created, error: cErr } = await supabase
              .from('chats')
              .insert({ user_id: user.id, type: 'librarian', course_id: course.id, title })
              .select('id')
              .single();
            if (cErr) {
              console.error('Librarian chat create failed', cErr);
            } else {
              chatIdRef.current = created.id;
            }
          } else if (chatIdRef.current) {
            await supabase.from('chats').update({ updated_at: new Date().toISOString() }).eq('id', chatIdRef.current);
          }
          if (chatIdRef.current) {
            await supabase.from('chat_messages').insert([
              { chat_id: chatIdRef.current, sender: 'user', content: query },
              { chat_id: chatIdRef.current, sender: 'ai', content: acc },
            ]);
          }
        } catch (persistErr) {
          console.error('Librarian history persist failed', persistErr);
        }
      }
    }
  };

  // ========== Chat view ==========
  if (course) {
    return (
      <div className="flex flex-col h-full max-w-lg mx-auto w-full">
        <div className="p-3 border-b border-border flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={() => { setCourse(null); setMessages([]); onClearInitial?.(); }} className="h-9 w-9">
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-sm truncate flex items-center gap-1">
              <span className="truncate">{course.course_name}</span>
              {course.is_verified && <VerifiedBadge size="sm" />}
            </p>
            <p className="text-[10px] text-muted-foreground truncate">
              {course.course_code ? `${course.course_code} • ` : ''}{course.tribe} • {course.program} • Y{course.year} S{course.semester}
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()} disabled={uploading}>
            {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
          </Button>
          <input ref={fileRef} type="file" accept={ACCEPT_DOCUMENTS} className="hidden" onChange={(e) => e.target.files?.[0] && handleUpload(e.target.files[0])} />
        </div>

        {docs.length > 0 && (
          <div className="px-3 py-2 border-b border-border max-h-32 overflow-y-auto">
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">Shared Library ({docs.length})</p>
            <div className="space-y-1">
              {docs.slice(0, 6).map(d => (
                <div key={d.id} className="flex items-center gap-2 text-xs">
                  <FileText className="w-3 h-3 text-muted-foreground shrink-0" />
                  <span className="truncate flex-1">{d.title}</span>
                  {d.status === 'ready' && <CheckCircle2 className="w-3 h-3 text-green-500 shrink-0" />}
                  {d.status === 'pending' && <Loader2 className="w-3 h-3 animate-spin text-muted-foreground shrink-0" />}
                  {d.status === 'duplicate' && <span className="text-[9px] text-amber-500">dup</span>}
                  {d.status === 'failed' && <AlertCircle className="w-3 h-3 text-destructive shrink-0" />}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {messages.length === 0 && (
            <div className="text-center text-xs text-muted-foreground py-8">
              Ask the Librarian anything about <strong>{course.course_name}</strong>. It uses shared course documents and live web references.
            </div>
          )}
          {messages.map((m, i) => (
            <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${m.role === 'user' ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground'}`}>
                {m.role === 'assistant' ? (
                  <div className="prose prose-sm dark:prose-invert max-w-none">
                    <ReactMarkdown>{m.content}</ReactMarkdown>
                  </div>
                ) : m.content}
              </div>
            </div>
          ))}
          {streaming && messages[messages.length - 1]?.role === 'user' && (
            <div className="flex justify-start"><div className="bg-muted rounded-2xl px-3 py-2"><Loader2 className="w-3 h-3 animate-spin" /></div></div>
          )}
        </div>

        <div className="p-3 border-t border-border flex gap-2">
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && send()}
            placeholder="Ask the Librarian..."
            disabled={streaming}
          />
          <Button onClick={send} disabled={streaming || !input.trim()} size="icon">
            <Send className="w-4 h-4" />
          </Button>
        </div>
      </div>
    );
  }

  // ========== Search / Create view ==========
  return (
    <div className="p-4 max-w-lg mx-auto w-full space-y-4">
      <div className="text-center space-y-2 mt-2">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-primary/10 mb-1">
          <BookOpen className="w-6 h-6 text-primary" />
        </div>
        <h2 className="text-xl font-bold">MIJEDU Librarian</h2>
        <p className="text-xs text-muted-foreground">Search the brain by course code, then add it to your Projects.</p>
      </div>

      <Card className="p-4 space-y-3">
        <Label className="text-xs">Course Code</Label>
        <div className="flex gap-2">
          <Input
            placeholder="e.g. CS201"
            value={searchCode}
            onChange={(e) => setSearchCode(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && searchByCode()}
            autoCapitalize="characters"
          />
          <Button onClick={searchByCode} disabled={searching}>
            {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
          </Button>
        </div>

        {results !== null && results.length > 0 && (
          <div className="space-y-2 pt-2">
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{results.length} match{results.length > 1 ? 'es' : ''}</p>
            {results.map((c) => (
              <div key={c.id} className="border border-border rounded-xl p-3 space-y-2">
                <div>
                  <p className="text-sm font-bold flex items-center gap-1">
                    <span className="truncate">{c.course_name}</span>
                    {c.is_verified && <VerifiedBadge size="sm" />}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {c.course_code} • {c.tribe} • {c.program} • Y{c.year} S{c.semester}
                  </p>
                </div>
                <Button size="sm" className="w-full h-8 text-xs" onClick={() => addToProjects(c)} disabled={adding === c.id}>
                  {adding === c.id ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" /> : <Plus className="w-3.5 h-3.5 mr-1.5" />}
                  Add to My Projects
                </Button>
              </div>
            ))}
          </div>
        )}

        {results !== null && results.length === 0 && !showCreate && (
          <div className="pt-2 text-center space-y-2">
            <p className="text-xs text-muted-foreground">No course found for "{searchCode}".</p>
            <Button variant="outline" size="sm" onClick={() => { setShowCreate(true); setForm((f) => ({ ...f, course_code: searchCode })); }}>
              <Plus className="w-3.5 h-3.5 mr-1.5" /> Create new course
            </Button>
          </div>
        )}

        {!showCreate && results === null && (
          <button type="button" className="w-full text-[11px] text-muted-foreground hover:text-foreground transition-colors pt-1" onClick={() => setShowCreate(true)}>
            Can't find it? Create a new course →
          </button>
        )}
      </Card>

      {showCreate && (
        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold">Create new course brain</p>
            <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setShowCreate(false)}>Cancel</Button>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Course Code</Label>
            <Input placeholder="e.g. CS201" value={form.course_code} onChange={(e) => setForm({ ...form, course_code: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Course Name</Label>
            <Input placeholder="e.g. Data Structures" value={form.course_name} onChange={(e) => setForm({ ...form, course_name: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Tribe</Label>
            <Select value={form.tribe} onValueChange={(v) => setForm({ ...form, tribe: v })}>
              <SelectTrigger><SelectValue placeholder="Select your tribe" /></SelectTrigger>
              <SelectContent>{tribes.map(t => <SelectItem key={t.name} value={t.name}>{t.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Program</Label>
            <Input placeholder="e.g. BSc Computer Science" value={form.program} onChange={(e) => setForm({ ...form, program: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Year</Label>
              <Select value={form.year} onValueChange={(v) => setForm({ ...form, year: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{[1,2,3,4,5,6].map(n => <SelectItem key={n} value={String(n)}>{n}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Semester</Label>
              <Select value={form.semester} onValueChange={(v) => setForm({ ...form, semester: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{[1,2].map(n => <SelectItem key={n} value={String(n)}>{n}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <Button onClick={createCourse} disabled={creating} className="w-full bg-gradient-to-r from-primary to-secondary">
            {creating ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Sparkles className="w-4 h-4 mr-2" />}
            Create & Add to Projects
          </Button>
        </Card>
      )}
    </div>
  );
};

export default Librarian;
