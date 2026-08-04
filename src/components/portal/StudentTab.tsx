import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Loader2, AlertCircle } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';

interface TribeOption { id: string; name: string; type: string }

const FORMAT_MISMATCH =
  'Invalid Student ID format for this institution. Please check your formatting and try again.';
const DUPLICATE_ID =
  'This Student ID is already registered to an active account.';

const StudentTab = () => {
  const navigate = useNavigate();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [tribes, setTribes] = useState<TribeOption[]>([]);
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // login
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // signup — Email, Password, Nickname, Tribe, Year of Study, Student ID
  const [su, setSu] = useState({
    email: '',
    password: '',
    nickname: '',
    tribe_id: '',
    year_of_study: '',
    student_id: '',
  });

  useEffect(() => {
    const load = async () => {
      // Only colleges should appear on the Student sign-up dropdown.
      const { data } = await supabase
        .from('tribes')
        .select('id,name,type')
        .eq('is_visible', true)
        .eq('type', 'college')
        .order('name');
      if (data) setTribes(data);
    };
    load();
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) { toast.error('Enter email and password'); return; }
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setLoading(false);
    if (error) { toast.error(error.message); return; }
    toast.success('Welcome back!');
    navigate('/');
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    // ID number is now optional — a student can sign up without one and add
    // it later from Profile settings. Mask/duplicate validation only runs
    // when a non-empty ID number is provided.
    if (!su.email.trim() || !su.password || !su.nickname.trim() || !su.tribe_id || !su.year_of_study) {
      toast.error('All fields are required'); return;
    }
    if (su.password.length < 6) { toast.error('Password must be at least 6 characters'); return; }
    if (su.nickname.trim().length < 2) { toast.error('Nickname must be at least 2 characters'); return; }

    const cleanedId = su.student_id.trim().toUpperCase().replace(/\s+/g, '');
    const cleanedNickname = su.nickname.trim();
    const yearInt = parseInt(su.year_of_study, 10);

    setLoading(true);
    try {
      if (cleanedId) {
        // 1. Mask validation
        const { data: ok, error: maskErr } = await supabase.rpc('validate_id_against_masks' as any, {
          _tribe_id: su.tribe_id,
          _student_id: cleanedId,
        });
        if (maskErr) throw maskErr;
        if (!ok) {
          setFormError(FORMAT_MISMATCH);
          setLoading(false);
          return;
        }

        // 2. Pre-check duplicate
        const { data: taken } = await supabase.rpc('profile_id_taken', {
          _tribe_id: su.tribe_id,
          _student_id: cleanedId,
        });
        if (taken) {
          setFormError(DUPLICATE_ID);
          setLoading(false);
          return;
        }
      }

      // 3. Sign up
      const tribe = tribes.find(t => t.id === su.tribe_id);
      const nickname = cleanedNickname;
      const redirectUrl = `${window.location.origin}/`;
      const { error: signUpErr } = await supabase.auth.signUp({
        email: su.email.trim(),
        password: su.password,
        options: {
          emailRedirectTo: redirectUrl,
          data: {
            nickname,
            tribe: tribe?.name,
            tribe_id: su.tribe_id,
            tribe_type: tribe?.type ?? 'college',
            year_of_study: yearInt,
            student_id_number: cleanedId,
            portal_type: 'student',
          },
        },
      });
      if (signUpErr) {
        if (/duplicate|unique/i.test(signUpErr.message)) {
          setFormError(DUPLICATE_ID);
        } else {
          toast.error(signUpErr.message);
        }
        setLoading(false);
        return;
      }

      toast.success('Welcome to Mijedu!');
      navigate('/');
    } catch (err: any) {
      if (err?.code === '23505' || /duplicate|unique/i.test(err?.message ?? '')) {
        setFormError(DUPLICATE_ID);
      } else {
        toast.error(err.message || 'Sign up failed');
      }
    } finally { setLoading(false); }
  };

  return (
    <div>
      <div className="flex gap-1 mb-5 p-1 rounded-xl bg-muted/50">
        {(['login', 'signup'] as const).map((m) => (
          <button key={m} type="button" onClick={() => { setMode(m); setFormError(null); }}
            className={`flex-1 min-h-[40px] rounded-lg text-sm font-medium ${mode === m ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'}`}>
            {m === 'login' ? 'Sign In' : 'Sign Up'}
          </button>
        ))}
      </div>

      {mode === 'login' ? (
        <form onSubmit={handleLogin} className="space-y-3">
          <div>
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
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
          {formError && (
            <Alert variant="destructive">
              <AlertCircle className="w-4 h-4" />
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          )}
          <div>
            <Label>Email</Label>
            <Input type="email" value={su.email} onChange={(e) => setSu(s => ({ ...s, email: e.target.value }))} />
          </div>
          <div>
            <Label>Password</Label>
            <Input type={showPwd ? 'text' : 'password'} value={su.password} onChange={(e) => setSu(s => ({ ...s, password: e.target.value }))} />
          </div>
          <div>
            <Label>Nickname (display name)</Label>
            <Input
              type="text"
              value={su.nickname}
              onChange={(e) => setSu(s => ({ ...s, nickname: e.target.value }))}
              placeholder="How others will see you"
              maxLength={32}
            />
            <p className="text-[11px] text-muted-foreground mt-1">Shown in chats, posts and tribe lists. Your Student ID stays private.</p>
          </div>
          <div>
            <Label>Campus / College</Label>
            <Select value={su.tribe_id} onValueChange={(v) => setSu(s => ({ ...s, tribe_id: v }))}>
              <SelectTrigger><SelectValue placeholder="Select your college" /></SelectTrigger>
              <SelectContent>
                {tribes.map(t => (
                  <SelectItem key={t.id} value={t.id}>
                    <span className="menu-label">{t.name}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Year of Study</Label>
            <Select value={su.year_of_study} onValueChange={(v) => setSu(s => ({ ...s, year_of_study: v }))}>
              <SelectTrigger><SelectValue placeholder="Select year" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="1">Year 1 — Freshman</SelectItem>
                <SelectItem value="2">Year 2 — Sophomore</SelectItem>
                <SelectItem value="3">Year 3 — Junior</SelectItem>
                <SelectItem value="4">Year 4+ — Senior</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Student ID Number (optional)</Label>
            <Input
              value={su.student_id}
              onChange={(e) => setSu(s => ({ ...s, student_id: e.target.value.toUpperCase() }))}
              placeholder="e.g. ABCD1234 — you can add this later in Settings"
              autoCapitalize="characters"
              className="font-mono tracking-wider"
            />
            <p className="text-[11px] text-muted-foreground mt-1">Only visible to you, your Tribe Admin and Super Admins.</p>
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
