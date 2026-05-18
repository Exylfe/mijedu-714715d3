import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Loader2, AlertCircle } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';

interface Props { portal: 'brand' | 'media' }

const DUPLICATE_ID = 'This ID is already registered to an active account.';

const CorporateTab = ({ portal }: Props) => {
  const navigate = useNavigate();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [loading, setLoading] = useState(false);
  const [showPwd, setShowPwd] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [idNumber, setIdNumber] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const dest = portal === 'brand' ? '/brand-hub' : '/feed';
  const label = portal === 'brand' ? 'Brand' : 'Media Hub';

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setLoading(false);
    if (error) { toast.error(error.message); return; }
    toast.success(`Welcome to your ${label} portal`);
    navigate(dest);
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!email.trim() || !password || !idNumber.trim()) { toast.error('All fields are required'); return; }
    if (password.length < 6) { toast.error('Password must be at least 6 characters'); return; }
    const cleanedId = idNumber.trim().toUpperCase().replace(/\s+/g, '');

    setLoading(true);
    try {
      // Duplicate pre-check (no tribe_id for corporate — global uniqueness on ID per portal_type)
      const { data: dupe } = await supabase
        .from('profiles')
        .select('user_id')
        .eq('portal_type', portal)
        .ilike('student_id_number', cleanedId)
        .neq('status', 'revoked')
        .maybeSingle();
      if (dupe) { setFormError(DUPLICATE_ID); setLoading(false); return; }

      const redirectUrl = `${window.location.origin}/`;
      const { data: signUpData, error: signUpErr } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: redirectUrl,
          data: {
            nickname: `${portal}_${cleanedId}`.toLowerCase(),
            portal_type: portal,
            student_id_number: cleanedId,
          },
        },
      });
      if (signUpErr) throw signUpErr;

      const userId = signUpData.user?.id;
      if (userId) {
        await supabase.from('profiles').update({
          portal_type: portal,
          student_id_number: cleanedId,
          is_verified: true,
        }).eq('user_id', userId);
        await supabase.from('user_roles').insert({ user_id: userId, role: 'vip_brand' as any })
          .then(() => {}, () => {});
      }

      toast.success(`${label} account created`);
      navigate(dest);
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
            {m === 'login' ? 'Sign In' : `Register ${label}`}
          </button>
        ))}
      </div>

      <form onSubmit={mode === 'login' ? handleLogin : handleSignup} className="space-y-3">
        {formError && (
          <Alert variant="destructive">
            <AlertCircle className="w-4 h-4" />
            <AlertDescription>{formError}</AlertDescription>
          </Alert>
        )}
        <div><Label>Email</Label><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div>
          <Label>Password</Label>
          <div className="relative">
            <Input type={showPwd ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} />
            <button type="button" onClick={() => setShowPwd(s => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground">
              {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>
        {mode === 'signup' && (
          <div>
            <Label>ID Number</Label>
            <Input
              value={idNumber}
              onChange={(e) => setIdNumber(e.target.value.toUpperCase())}
              placeholder="Company / Hub ID"
              autoCapitalize="characters"
              className="font-mono tracking-wider"
            />
          </div>
        )}
        <Button type="submit" disabled={loading} className="w-full min-h-[44px] bg-gradient-to-r from-primary to-secondary">
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : mode === 'login' ? 'Sign In' : `Register ${label}`}
        </Button>
      </form>
    </div>
  );
};

export default CorporateTab;
