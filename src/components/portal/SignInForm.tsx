import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Eye, EyeOff, Loader2 } from 'lucide-react';

/**
 * One shared sign-in screen for everyone (students, pending applicants,
 * brand/page owners, team members, tribe_admins, super_admins). Role is
 * resolved post-auth via useUserRole.ts — never chosen at login.
 */
const SignInForm = () => {
  const navigate = useNavigate();
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [isNative, setIsNative] = useState(false);

  useEffect(() => {
    // Detect Capacitor native runtime to hide OAuth popups that don't work
    // inside the Android webview.
    import('@capacitor/core')
      .then((cap) => setIsNative(cap.Capacitor?.isNativePlatform?.() ?? false))
      .catch(() => setIsNative(false));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) { toast.error('Enter email and password'); return; }
    setLoading(true);
    const { error } = await signIn(email.trim(), password);
    setLoading(false);
    if (error) { toast.error(error.message); return; }
    toast.success('Welcome back!');
    // onAuthStateChange updates AuthContext; RootRedirect routes to the
    // right home (/feed | /pending | /entity-pending | /gatekeeper | ...).
    navigate('/', { replace: true });
  };

  const handleGoogle = async () => {
    setLoading(true);
    try {
      const webBase = import.meta.env.VITE_APP_URL || window.location.origin;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${webBase}/auth/callback` },
      });
      if (error) toast.error(String(error));
    } catch {
      toast.error('Google sign-in failed');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!email.trim()) { toast.error('Enter your email address first'); return; }
    setLoading(true);
    try {
      const cap = await import('@capacitor/core').catch(() => null);
      const isNative = cap?.Capacitor?.isNativePlatform?.() ?? false;
      const webBase = import.meta.env.VITE_APP_URL || (isNative ? 'https://mijedu.vercel.app' : window.location.origin);
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${webBase}/reset-password`,
      });
      if (error) toast.error(error.message);
      else toast.success('Password reset link sent to your email');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div>
        <Label htmlFor="portal-email">Email</Label>
        <Input
          id="portal-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
        />
      </div>
      <div>
        <Label htmlFor="portal-pwd">Password</Label>
        <div className="relative">
          <Input
            id="portal-pwd"
            type={showPwd ? 'text' : 'password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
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

      <Button type="submit" disabled={loading} className="w-full min-h-[44px] bg-gradient-to-r from-primary to-secondary">
        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Sign In'}
      </Button>

      <button
        type="button"
        onClick={handleForgotPassword}
        disabled={loading}
        className="w-full text-center text-xs text-muted-foreground hover:text-primary transition-colors"
      >
        Forgot password?
      </button>

      {/* Google — web only (OAuth popups don't work in the Capacitor webview) */}
      {!isNative && (
        <>
          <GoogleDivider />
          <GoogleButton disabled={loading} onGoogle={handleGoogle} />
        </>
      )}
    </form>
  );
};

const GoogleDivider = () => (
  <div className="flex items-center gap-3">
    <div className="flex-1 h-px bg-border" />
    <span className="text-xs text-muted-foreground">or</span>
    <div className="flex-1 h-px bg-border" />
  </div>
);

const GoogleButton = ({ disabled, onGoogle }: { disabled: boolean; onGoogle: () => void }) => (
  <Button
    type="button"
    variant="outline"
    disabled={disabled}
    onClick={onGoogle}
    className="w-full min-h-[44px] gap-3 text-sm font-medium"
  >
    <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
    </svg>
    Continue with Google
  </Button>
);

export default SignInForm;
