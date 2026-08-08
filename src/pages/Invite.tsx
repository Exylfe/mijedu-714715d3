import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Helmet } from 'react-helmet-async';
import { Mail, Lock, Eye, EyeOff, Loader2, CheckCircle2, XCircle, UserPlus } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import AdaptiveLogo from '@/components/AdaptiveLogo';

interface InviteInfo {
  id: string;
  entity_type: string;
  entity_id: string;
  entity_name: string;
  email: string;
  team_role: string;
  expires_at: string;
}

const ROLE_LABEL: Record<string, string> = {
  owner: 'Owner',
  admin: 'Admin',
  editor: 'Editor',
  viewer: 'Viewer',
};

/**
 * Invite acceptance flow (§6.4). Public route — reads everything from the
 * token (entity name + team role), never asks the user to re-enter it.
 * No session → stripped signup form (email locked, no tabs/dropdowns).
 * Session → Accept / Decline prompt.
 */
const Invite = () => {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const { user, signUp } = useAuth();

  const [invite, setInvite] = useState<InviteInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [invalid, setInvalid] = useState(false);

  // signup fields (session-less path)
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token) { setInvalid(true); setLoading(false); return; }
    (async () => {
      const { data, error } = await supabase.rpc('get_entity_invite', { p_token: token });
      const row = Array.isArray(data) ? data[0] : data;
      if (error || !row) {
        setInvalid(true);
      } else {
        setInvite(row as unknown as InviteInfo);
      }
      setLoading(false);
    })();
  }, [token]);

  const accept = async () => {
    if (!token) return;
    setBusy(true);
    const { error } = await supabase.rpc('accept_entity_invite', { p_token: token });
    setBusy(false);
    if (error) {
      toast.error(error.message === 'invite_invalid' ? 'This invite is no longer valid.' : error.message);
      return;
    }
    toast.success(`You joined ${invite?.entity_name ?? 'the team'}!`);
    navigate('/', { replace: true });
  };

  const decline = () => {
    toast.info('Invite declined.');
    navigate('/', { replace: true });
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invite || !password) { toast.error('Enter a password'); return; }
    if (password.length < 6) { toast.error('Password must be at least 6 characters'); return; }
    setBusy(true);
    const nickname = invite.email.split('@')[0] || 'new member';
    const { data, error } = await supabase.auth.signUp({
      email: invite.email,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/`,
        data: { nickname },
      },
    });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    // The handle_new_user trigger auto-accepts a matching pending invite
    // (same email) right after the profile is created.
    if (data.session) {
      toast.success(`Welcome! You joined ${invite.entity_name}.`);
    } else {
      toast.success('Account created — check your email to confirm, then open this invite link again.');
    }
    navigate('/', { replace: true });
  };

  const handleGoogle = async () => {
    setBusy(true);
    try {
      const webBase = import.meta.env.VITE_APP_URL || window.location.origin;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${webBase}/invite/${token}` },
      });
      if (error) toast.error(String(error));
    } catch {
      toast.error('Google sign-in failed');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-neon-purple border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (invalid || !invite) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center px-4 text-center">
        <Helmet><title>Invalid Invite — MIJEDU</title></Helmet>
        <XCircle className="w-14 h-14 text-destructive mb-4" />
        <h1 className="text-xl font-bold text-foreground">Invite not found</h1>
        <p className="mt-2 text-sm text-muted-foreground max-w-xs">
          This invite link is invalid or has expired. Ask the person who invited you to send a new one.
        </p>
        <Button className="mt-6" onClick={() => navigate('/')}>Go to Home</Button>
      </div>
    );
  }

  const entityLabel = invite.entity_type === 'tribe' ? 'Tribe' : invite.entity_type === 'brand' ? 'Brand' : 'Page';

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center px-4 py-8" style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 2rem)' }}>
      <Helmet><title>You're invited — MIJEDU</title></Helmet>

      <div className="fixed inset-0 overflow-hidden pointer-events-none -z-10">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-neon-purple/15 rounded-full blur-3xl" />
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-neon-pink/15 rounded-full blur-3xl" />
      </div>

      <motion.div
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="w-full max-w-md rounded-3xl border border-border/50 bg-card/60 backdrop-blur-xl p-6 shadow-xl"
      >
        <div className="flex flex-col items-center mb-6">
          <AdaptiveLogo size="w-16 h-16" />
          <div className="mt-4 w-12 h-12 rounded-2xl bg-gradient-to-br from-neon-purple/20 to-neon-pink/20 flex items-center justify-center">
            <UserPlus className="w-6 h-6 text-neon-purple" />
          </div>
          <h1 className="mt-3 text-xl font-bold text-foreground">You're invited!</h1>
          <p className="mt-1 text-sm text-muted-foreground text-center">
            Join <span className="font-semibold text-foreground">{invite.entity_name}</span> on MIJEDU as a{' '}
            <span className="font-semibold text-neon-purple">{ROLE_LABEL[invite.team_role] ?? invite.team_role}</span>
            <span className="block text-xs mt-1">{entityLabel} team member</span>
          </p>
        </div>

        {user ? (
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground text-center">
              Signed in as <span className="text-foreground font-medium">{user.email}</span>
            </p>
            <Button
              onClick={accept}
              disabled={busy}
              className="w-full min-h-[44px] bg-gradient-to-r from-primary to-secondary"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4 mr-2" />}
              Accept Invite
            </Button>
            <Button
              onClick={decline}
              disabled={busy}
              variant="ghost"
              className="w-full min-h-[44px] text-muted-foreground"
            >
              Decline
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSignup} className="space-y-3">
            <p className="text-xs text-muted-foreground">
              Create your free account to join — your email is already set from the invite.
            </p>
            <div>
              <Label>Email</Label>
              <div className="relative">
                <Input type="email" value={invite.email} disabled className="pr-9" />
                <Mail className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              </div>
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
                <button
                  type="button"
                  onClick={() => setShowPwd(s => !s)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground"
                  aria-label={showPwd ? 'Hide password' : 'Show password'}
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <Button type="submit" disabled={busy} className="w-full min-h-[44px] bg-gradient-to-r from-primary to-secondary">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Create Account & Accept'}
            </Button>

            <div className="flex items-center gap-3">
              <div className="flex-1 h-px bg-border" />
              <span className="text-xs text-muted-foreground">or</span>
              <div className="flex-1 h-px bg-border" />
            </div>
            <Button type="button" variant="outline" disabled={busy} onClick={handleGoogle} className="w-full min-h-[44px] gap-3 text-sm font-medium">
              <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
              </svg>
              Continue with Google
            </Button>
          </form>
        )}
      </motion.div>
    </div>
  );
};

export default Invite;
