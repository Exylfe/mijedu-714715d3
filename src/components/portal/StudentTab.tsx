import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import StudentIdCapture from './StudentIdCapture';
import { Eye, EyeOff, Loader2, AlertCircle } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';

interface TribeOption { id: string; name: string; type: string }

const MISMATCH_MSG =
  'Academic credential mismatch. Please double-check your Student ID, Full Name, or Program configuration against your official university profile.';

const StudentTab = () => {
  const navigate = useNavigate();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [tribes, setTribes] = useState<TribeOption[]>([]);
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [mismatch, setMismatch] = useState(false);

  // login
  const [nickname, setNickname] = useState('');
  const [password, setPassword] = useState('');

  // signup (3 required fields + auth basics + optional metadata)
  const [su, setSu] = useState({
    tribe_id: '',
    student_id: '',
    full_name: '',
    program: '',
    faculty: '',
    academic_year: '',
    nickname: '',
    email: '',
    password: '',
  });
  const [idCard, setIdCard] = useState<File | null>(null);

  useEffect(() => {
    const load = async () => {
      const { data } = await supabase.from('tribes').select('id,name,type').eq('is_visible', true).order('name');
      if (data) setTribes(data);
    };
    load();
    const channel = supabase
      .channel(`portal-tribes-${Date.now()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tribes' }, load)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nickname.trim() || !password) { toast.error('Enter nickname and password'); return; }
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('nickname-login', {
        body: { nickname: nickname.trim(), password },
      });
      if (error || !data?.access_token) throw new Error(data?.error || error?.message || 'Login failed');
      const { error: sessErr } = await supabase.auth.setSession({
        access_token: data.access_token,
        refresh_token: data.refresh_token,
      });
      if (sessErr) throw sessErr;
      toast.success('Welcome back!');
      // Routing decision happens via AuthRoute guard on next render.
      navigate('/');
    } catch (err: any) {
      toast.error(err.message || 'Invalid nickname or password');
    } finally { setLoading(false); }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setMismatch(false);
    const required: [string, string][] = [
      ['tribe_id', 'Tribe'], ['student_id', 'Student ID'], ['full_name', 'Full name'],
      ['program', 'Program'], ['nickname', 'Nickname'], ['email', 'Email'], ['password', 'Password'],
    ];
    for (const [k, label] of required) if (!(su as any)[k]?.toString().trim()) { toast.error(`${label} is required`); return; }
    if (su.password.length < 6) { toast.error('Password must be at least 6 characters'); return; }
    if (!idCard) { toast.error('Please capture your Student ID card'); return; }

    setLoading(true);
    try {
      // 1. Relaxed 3-field roster check → returns roster row id or null
      const { data: rosterId, error: rosterErr } = await supabase.rpc('verify_student_roster_v2' as any, {
        _tribe_id: su.tribe_id,
        _student_id: su.student_id,
        _full_name: su.full_name,
        _program: su.program,
      });
      if (rosterErr) throw rosterErr;
      if (!rosterId) {
        setMismatch(true);
        setLoading(false);
        return;
      }

      // 2. Nickname uniqueness
      const { data: existing } = await supabase
        .from('profiles').select('user_id').ilike('nickname', su.nickname.trim()).maybeSingle();
      if (existing) { toast.error('Nickname already taken'); setLoading(false); return; }

      // 3. Sign up
      const tribe = tribes.find(t => t.id === su.tribe_id);
      const redirectUrl = `${window.location.origin}/`;
      const { data: signUpData, error: signUpErr } = await supabase.auth.signUp({
        email: su.email.trim(),
        password: su.password,
        options: {
          emailRedirectTo: redirectUrl,
          data: {
            nickname: su.nickname.trim(),
            tribe: tribe?.name,
            tribe_type: tribe?.type ?? 'college',
          },
        },
      });
      if (signUpErr) throw signUpErr;
      const userId = signUpData.user?.id;
      if (!userId) throw new Error('Signup failed');

      // 4. Upload ID card (streamed direct to Storage — never base64'd into state)
      let id_url: string | null = null;
      const ext = idCard.name.split('.').pop() || 'jpg';
      const path = `${userId}/id-card.${ext}`;
      const { error: upErr } = await supabase.storage.from('student-ids').upload(path, idCard, { upsert: true });
      if (!upErr) id_url = path;

      // 5. Patch profile with verified roster data (optional fields kept as metadata)
      await supabase.from('profiles').update({
        tribe_id: su.tribe_id,
        tribe: tribe?.name,
        tribe_type: tribe?.type ?? 'college',
        faculty: su.faculty || null,
        program: su.program,
        academic_year: su.academic_year || null,
        student_id_number: su.student_id,
        full_name: su.full_name,
        student_id_card_url: id_url,
        portal_type: 'student',
        is_verified: true,
      }).eq('user_id', userId);

      // 6. Enroll: claim roster slot atomically, either go active or get queued
      const { data: enrollRes, error: enrollErr } = await supabase.rpc('enroll_student' as any, {
        _tribe_id: su.tribe_id,
        _roster_id: rosterId as unknown as string,
      });
      if (enrollErr) throw enrollErr;

      const status = (enrollRes as any)?.status;
      if (status === 'queued') {
        toast.success("You're on the waiting list. We'll let you in as soon as a slot opens.");
        navigate('/queue');
      } else {
        toast.success('Welcome to Mijedu!');
        navigate('/feed');
      }
    } catch (err: any) {
      toast.error(err.message || 'Sign up failed');
    } finally { setLoading(false); }
  };

  return (
    <div>
      <div className="flex gap-1 mb-5 p-1 rounded-xl bg-muted/50">
        {(['login', 'signup'] as const).map((m) => (
          <button key={m} type="button" onClick={() => setMode(m)}
            className={`flex-1 min-h-[40px] rounded-lg text-sm font-medium ${mode === m ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'}`}>
            {m === 'login' ? 'Sign In' : 'Sign Up'}
          </button>
        ))}
      </div>

      {mode === 'login' ? (
        <form onSubmit={handleLogin} className="space-y-3">
          <div>
            <Label htmlFor="nickname">Nickname</Label>
            <Input id="nickname" value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="your_nickname" autoComplete="username" />
          </div>
          <div>
            <Label htmlFor="pwd">Password</Label>
            <div className="relative">
              <Input id="pwd" type={showPwd ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
              <button type="button" onClick={() => setShowPwd(s => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground">
                {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <Button type="submit" disabled={loading} className="w-full min-h-[44px] bg-gradient-to-r from-primary to-secondary">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Sign In'}
          </Button>
        </form>
      ) : (
        <form onSubmit={handleSignup} className="space-y-3">
          {mismatch && (
            <Alert variant="destructive">
              <AlertCircle className="w-4 h-4" />
              <AlertDescription>{MISMATCH_MSG}</AlertDescription>
            </Alert>
          )}
          <div>
            <Label>Campus Tribe</Label>
            <Select value={su.tribe_id} onValueChange={(v) => setSu(s => ({ ...s, tribe_id: v }))}>
              <SelectTrigger><SelectValue placeholder="Select your tribe" /></SelectTrigger>
              <SelectContent>
                {tribes.map(t => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          {/* The 3 verified fields */}
          <div><Label>Student ID #</Label><Input value={su.student_id} onChange={(e) => setSu(s => ({ ...s, student_id: e.target.value }))} placeholder="exact match" /></div>
          <div><Label>Official Full Name</Label><Input value={su.full_name} onChange={(e) => setSu(s => ({ ...s, full_name: e.target.value }))} placeholder="as on your university record" /></div>
          <div><Label>Program / Course</Label><Input value={su.program} onChange={(e) => setSu(s => ({ ...s, program: e.target.value }))} placeholder="e.g. BSc Computer Science" /></div>

          {/* Optional metadata */}
          <div className="grid grid-cols-2 gap-2">
            <div><Label>Faculty (optional)</Label><Input value={su.faculty} onChange={(e) => setSu(s => ({ ...s, faculty: e.target.value }))} /></div>
            <div><Label>Year (optional)</Label><Input value={su.academic_year} onChange={(e) => setSu(s => ({ ...s, academic_year: e.target.value }))} placeholder="2025/26" /></div>
          </div>

          <div><Label>App Nickname</Label><Input value={su.nickname} onChange={(e) => setSu(s => ({ ...s, nickname: e.target.value }))} placeholder="public display + login" /></div>
          <div><Label>Email (for recovery)</Label><Input type="email" value={su.email} onChange={(e) => setSu(s => ({ ...s, email: e.target.value }))} /></div>
          <div>
            <Label>Password</Label>
            <Input type={showPwd ? 'text' : 'password'} value={su.password} onChange={(e) => setSu(s => ({ ...s, password: e.target.value }))} />
          </div>
          <div>
            <Label>Student ID Card Photo</Label>
            <StudentIdCapture file={idCard} onChange={setIdCard} />
          </div>
          <Button type="submit" disabled={loading} className="w-full min-h-[44px] bg-gradient-to-r from-primary to-secondary">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Create Student Account'}
          </Button>
        </form>
      )}
    </div>
  );
};

export default StudentTab;
