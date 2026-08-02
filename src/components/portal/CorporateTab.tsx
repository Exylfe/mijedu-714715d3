import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Loader2, AlertCircle } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';

interface Props { portal: 'brand' | 'media' }

interface BrandOption { id: string; brand_name: string; required_email_domain: string | null }
interface MediaOption { id: string; name: string }

const DUPLICATE_ID = 'This ID is already registered to an active account.';

const CorporateTab = ({ portal }: Props) => {
  const navigate = useNavigate();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [loading, setLoading] = useState(false);
  const [showPwd, setShowPwd] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [idNumber, setIdNumber] = useState('');
  const [orgId, setOrgId] = useState('');
  const [brands, setBrands] = useState<BrandOption[]>([]);
  const [mediaHubs, setMediaHubs] = useState<MediaOption[]>([]);
  const [formError, setFormError] = useState<string | null>(null);

  const dest = portal === 'brand' ? '/brand-hub' : '/feed';
  const label = portal === 'brand' ? 'Brand' : 'Media Hub';

  // Load portal-scoped options: only existing brands for portal=brand, only media tribes for portal=media.
  useEffect(() => {
    (async () => {
      if (portal === 'brand') {
        const { data } = await supabase
          .from('brands')
          .select('id, brand_name, required_email_domain')
          .eq('is_active', true)
          .order('brand_name');
        if (data) setBrands(data as BrandOption[]);
      } else {
        const { data } = await supabase
          .from('tribes')
          .select('id, name, type')
          .eq('is_visible', true)
          .eq('type', 'media')
          .order('name');
        if (data) setMediaHubs(data.map(d => ({ id: d.id, name: d.name })));
      }
    })();
  }, [portal]);

  const selectedBrand = brands.find(b => b.id === orgId) || null;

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
    if (!email.trim() || !password || !idNumber.trim() || !orgId) {
      toast.error('All fields are required'); return;
    }
    if (password.length < 6) { toast.error('Password must be at least 6 characters'); return; }

    const cleanedEmail = email.trim().toLowerCase();
    const cleanedId = idNumber.trim().toUpperCase().replace(/\s+/g, '');

    // Brand email-domain enforcement (only when chosen brand requires one)
    if (portal === 'brand' && selectedBrand?.required_email_domain) {
      const required = selectedBrand.required_email_domain.toLowerCase().replace(/^@/, '');
      const emailDomain = cleanedEmail.split('@')[1];
      if (emailDomain !== required) {
        setFormError(`This brand requires an @${required} email address.`);
        return;
      }
    }

    setLoading(true);
    try {
      // Duplicate pre-check (via SECURITY DEFINER RPC — student_id_number is not readable directly)
      const { data: taken } = await supabase.rpc('corporate_id_taken', {
        _portal: portal,
        _student_id: cleanedId,
      });
      if (taken) { setFormError(DUPLICATE_ID); setLoading(false); return; }

      const redirectUrl = `${window.location.origin}/`;
      const orgLabel = portal === 'brand'
        ? selectedBrand?.brand_name
        : mediaHubs.find(m => m.id === orgId)?.name;
      const { data: signUpData, error: signUpErr } = await supabase.auth.signUp({
        email: cleanedEmail,
        password,
        options: {
          emailRedirectTo: redirectUrl,
          data: {
            nickname: `${portal}_${cleanedId}`.toLowerCase(),
            portal_type: portal,
            student_id_number: cleanedId,
            tribe: portal === 'media' ? orgLabel : undefined,
            tribe_id: portal === 'media' ? orgId : undefined,
            tribe_type: portal === 'media' ? 'media' : undefined,
            brand_id: portal === 'brand' ? orgId : undefined,
          },
        },
      });
      if (signUpErr) throw signUpErr;

      const userId = signUpData.user?.id;
      if (userId) {
        // Activate via SECURITY DEFINER RPC (is_verified is not directly updatable)
        const { error: activateErr } = await supabase.rpc('corporate_activate_profile' as any, {
          _portal: portal,
          _student_id: cleanedId,
        });
        if (activateErr) throw activateErr;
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

  const orgEmpty = (portal === 'brand' && brands.length === 0)
    || (portal === 'media' && mediaHubs.length === 0);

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
          <>
            <div>
              <Label>{portal === 'brand' ? 'Brand' : 'Media Hub'}</Label>
              <Select value={orgId} onValueChange={setOrgId}>
                <SelectTrigger>
                  <SelectValue placeholder={orgEmpty
                    ? `No ${label.toLowerCase()}s available yet`
                    : `Select your ${label.toLowerCase()}`} />
                </SelectTrigger>
                <SelectContent>
                  {portal === 'brand'
                    ? brands.map(b => (
                      <SelectItem key={b.id} value={b.id}>
                        <span className="menu-label">{b.brand_name}</span>
                      </SelectItem>))
                    : mediaHubs.map(m => (
                      <SelectItem key={m.id} value={m.id}>
                        <span className="menu-label">{m.name}</span>
                      </SelectItem>))}
                </SelectContent>
              </Select>
              {portal === 'brand' && selectedBrand?.required_email_domain && (
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Requires an <span className="font-mono">@{selectedBrand.required_email_domain.replace(/^@/, '')}</span> email.
                </p>
              )}
            </div>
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
