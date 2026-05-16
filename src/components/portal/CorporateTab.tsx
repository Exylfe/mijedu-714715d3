import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Loader2 } from 'lucide-react';

interface Props { portal: 'brand' | 'media' }

const CorporateTab = ({ portal }: Props) => {
  const navigate = useNavigate();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [loading, setLoading] = useState(false);
  const [showPwd, setShowPwd] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [company, setCompany] = useState('');
  const [code, setCode] = useState('');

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
    if (!email.trim() || !password || !company.trim() || code.trim().length !== 6) {
      toast.error('All fields are required (code must be 6 chars)'); return;
    }
    setLoading(true);
    try {
      const redirectUrl = `${window.location.origin}/`;
      const { data: signUpData, error: signUpErr } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: redirectUrl,
          data: { company_name: company.trim(), portal_type: portal },
        },
      });
      if (signUpErr) throw signUpErr;

      // Consume corporate code now that we are authenticated
      const { data: result, error: consumeErr } = await supabase.rpc('consume_corporate_code', {
        _email: email.trim(),
        _code: code.trim().toUpperCase(),
      });
      if (consumeErr) throw consumeErr;
      const ok = (result as any)?.ok;
      const expectedPortal = (result as any)?.portal;
      if (!ok || expectedPortal !== portal) {
        // Roll back auth user
        await supabase.functions.invoke('revoke-signup', {}).catch(() => {});
        await supabase.auth.signOut().catch(() => {});
        const reason = (result as any)?.reason || (expectedPortal && expectedPortal !== portal ? 'wrong_portal' : 'invalid');
        toast.error(
          reason === 'already_used' ? 'This code has already been used'
          : reason === 'wrong_portal' ? `This code is for ${expectedPortal}, not ${portal}`
          : 'Email and code do not match our records',
        );
        setLoading(false); return;
      }

      const userId = signUpData.user?.id;
      if (userId) {
        await supabase.from('profiles').update({
          brand_name: company.trim(),
          full_name: company.trim(),
          portal_type: portal,
          is_verified: true,
        }).eq('user_id', userId);
        // Add vip_brand role
        await supabase.from('user_roles').insert({ user_id: userId, role: 'vip_brand' as any }).select().single().then(() => {}, () => {});
        if (portal === 'brand') {
          await supabase.from('brands').insert({
            user_id: userId, brand_name: company.trim(), status: 'approved', is_active: true,
          }).select().single().then(() => {}, () => {});
        }
      }

      toast.success(`${label} account verified`);
      navigate(dest);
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
            {m === 'login' ? 'Sign In' : 'Register Company'}
          </button>
        ))}
      </div>

      <form onSubmit={mode === 'login' ? handleLogin : handleSignup} className="space-y-3">
        <div><Label>Corporate Email</Label><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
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
          <>
            <div><Label>Company Name</Label><Input value={company} onChange={(e) => setCompany(e.target.value)} /></div>
            <div>
              <Label>6-Character Verification Code</Label>
              <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={6} placeholder="ABC123" className="tracking-widest text-center font-mono" />
            </div>
          </>
        )}
        <Button type="submit" disabled={loading} className="w-full min-h-[44px] bg-gradient-to-r from-primary to-secondary">
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : mode === 'login' ? 'Sign In' : `Register ${label}`}
        </Button>
      </form>
    </div>
  );
};

export default CorporateTab;
