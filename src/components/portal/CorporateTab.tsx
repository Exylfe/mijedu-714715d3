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

/**
 * Brand / Media Hub signup — a pending APPLICATION, not an entity yet.
 * No dropdown, no ID number: just the org/hub name (entity_application_name)
 * typed at signup. A super_admin reviews the application and promotes it
 * (promote_entity_application) before the user gets brand/page access.
 */
const CorporateTab = ({ portal }: Props) => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [showPwd, setShowPwd] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [orgName, setOrgName] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const isBrand = portal === 'brand';
  const label = isBrand ? 'Brand' : 'Media Hub';
  const nameLabel = isBrand ? 'Organization name' : 'Media Hub name';
  const namePlaceholder = isBrand ? 'e.g. Tasty Treats Ltd' : 'e.g. Campus Radio 88.1';

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!email.trim() || !password || !orgName.trim()) {
      toast.error('All fields are required'); return;
    }
    if (password.length < 6) { toast.error('Password must be at least 6 characters'); return; }

    setLoading(true);
    try {
      const cleanedEmail = email.trim().toLowerCase();
      const cleanedName = orgName.trim();
      const redirectUrl = `${window.location.origin}/`;
      const { error: signUpErr } = await supabase.auth.signUp({
        email: cleanedEmail,
        password,
        options: {
          emailRedirectTo: redirectUrl,
          data: {
            nickname: cleanedName,
            portal_type: portal,
            entity_application_name: cleanedName,
          },
        },
      });
      if (signUpErr) {
        if (signUpErr.message.includes('already registered')) {
          setFormError('This email is already registered. Please sign in instead.');
        } else {
          toast.error(signUpErr.message);
        }
        setLoading(false);
        return;
      }

      toast.success(`${label} application submitted for review!`);
      // handle_new_user trigger created the profile with entity_application;
      // RootRedirect sends the applicant to /entity-pending.
      navigate('/');
    } catch (err) {
      toast.error((err as Error)?.message || 'Sign up failed');
    } finally { setLoading(false); }
  };

  return (
    <div>
      <p className="text-xs text-muted-foreground mb-4">
        {isBrand
          ? 'Register your organization for review. A super admin approves your application before you can run your brand storefront.'
          : 'Register your media hub for review. A super admin approves your application before you can run your hub page.'}
      </p>
      <form onSubmit={handleSignup} className="space-y-3">
        {formError && (
          <Alert variant="destructive">
            <AlertCircle className="w-4 h-4" />
            <AlertDescription>{formError}</AlertDescription>
          </Alert>
        )}
        <div>
          <Label>Email</Label>
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        </div>
        <div>
          <Label>Password</Label>
          <div className="relative">
            <Input
              type={showPwd ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
            />
            <button type="button" onClick={() => setShowPwd(s => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground">
              {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>
        <div>
          <Label>{nameLabel}</Label>
          <Input
            type="text"
            value={orgName}
            onChange={(e) => setOrgName(e.target.value)}
            placeholder={namePlaceholder}
            maxLength={80}
          />
          <p className="text-[11px] text-muted-foreground mt-1">The name shown publicly once your application is approved.</p>
        </div>
        <Button type="submit" disabled={loading} className="w-full min-h-[44px] bg-gradient-to-r from-primary to-secondary">
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : `Apply as ${label}`}
        </Button>
      </form>
    </div>
  );
};

export default CorporateTab;
