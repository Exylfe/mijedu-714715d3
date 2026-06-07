import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';

const AuthCallback = () => {
  const navigate = useNavigate();

  useEffect(() => {
    const handleCallback = async () => {
      try {
        // With detectSessionInUrl:false we must parse the URL ourselves.
        const url = new URL(window.location.href);
        const code = url.searchParams.get('code');
        const hash = window.location.hash || '';

        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(window.location.href);
          if (error) {
            console.error('[AuthCallback] exchangeCodeForSession error', error);
            navigate('/auth', { replace: true });
            return;
          }
        } else if (hash.includes('access_token')) {
          // Implicit-flow tokens in the URL hash — let supabase consume them
          // by writing the parsed values into storage via getSessionFromUrl.
          const params = new URLSearchParams(hash.replace(/^#/, ''));
          const access_token = params.get('access_token');
          const refresh_token = params.get('refresh_token');
          if (access_token && refresh_token) {
            const { error } = await supabase.auth.setSession({ access_token, refresh_token });
            if (error) {
              console.error('[AuthCallback] setSession error', error);
              navigate('/auth', { replace: true });
              return;
            }
          }
        }

        const { data: { session } } = await supabase.auth.getSession();
        if (!session) {
          navigate('/auth', { replace: true });
          return;
        }

        const { data: profile } = await supabase
          .from('profiles')
          .select('tribe_id, is_verified')
          .eq('user_id', session.user.id)
          .maybeSingle();

        if (!profile || !profile.tribe_id || !profile.is_verified) {
          navigate('/pending', { replace: true });
        } else {
          navigate('/feed', { replace: true });
        }
      } catch (err) {
        console.error('[AuthCallback] unexpected error', err);
        navigate('/auth', { replace: true });
      }
    };

    handleCallback();
  }, [navigate]);

  return (
    <div className="min-h-screen bg-background flex items-center justify-center">
      <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
    </div>
  );
};

export default AuthCallback;
