import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { IdCard, Users } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import OnboardingTutorial from './OnboardingTutorial';

export const REPLAY_TUTORIAL_EVENT = 'mijedu:replay-tutorial';

/** Routes where a full-screen takeover would get in the way. */
const BLOCKED_PREFIXES = ['/auth', '/portal', '/welcome', '/reset-password', '/auth-callback', '/invite', '/pending', '/queue', '/entity-pending'];

const OnboardingGate = () => {
  const { user, profile, refreshProfile } = useAuth();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [replay, setReplay] = useState(false);
  const [hasStudentId, setHasStudentId] = useState<boolean | null>(null);

  const completed = (profile as unknown as { has_completed_onboarding?: boolean } | null)?.has_completed_onboarding;
  const blocked = BLOCKED_PREFIXES.some((p) => location.pathname.startsWith(p));

  // Manual replay from Settings.
  useEffect(() => {
    const handler = () => {
      setReplay(true);
      setOpen(true);
    };
    window.addEventListener(REPLAY_TUTORIAL_EVENT, handler);
    return () => window.removeEventListener(REPLAY_TUTORIAL_EVENT, handler);
  }, []);

  // First-run trigger.
  useEffect(() => {
    if (!user || !profile || blocked) return;
    if (completed === false && !profile.is_verified === false) {
      // verified users only — unverified users are routed to /pending anyway
    }
    if (completed === false && profile.is_verified) {
      setReplay(false);
      setOpen(true);
    }
  }, [user, profile, completed, blocked]);

  // Which CTA to show on the last screen.
  useEffect(() => {
    if (!open || hasStudentId !== null) return;
    let cancelled = false;
    supabase.rpc('get_my_student_id').then(({ data }) => {
      if (!cancelled) setHasStudentId(Boolean(data));
    });
    return () => {
      cancelled = true;
    };
  }, [open, hasStudentId]);

  if (!open || blocked) return null;

  const needsId = hasStudentId === false;

  const handleClose = async () => {
    setOpen(false);
    if (replay || !user) return;
    await supabase.from('profiles').update({ has_completed_onboarding: true }).eq('user_id', user.id);
    await refreshProfile();
  };

  return (
    <OnboardingTutorial
      onClose={handleClose}
      ctaLabel={needsId ? 'Add your Student ID' : 'Join your Tribe'}
      ctaPath={needsId ? '/settings' : '/explore'}
      ctaIcon={needsId ? IdCard : Users}
    />
  );
};

export default OnboardingGate;
