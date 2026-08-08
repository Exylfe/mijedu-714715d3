import { motion } from 'framer-motion';
import { Navigate, useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { Clock, LogOut, Home } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import AdaptiveLogo from '@/components/AdaptiveLogo';
import { Button } from '@/components/ui/button';

/**
 * Locked preview state for pending Brand/Media applicants (post-signup,
 * pre-approval). No admin console link, no shop/page management UI until
 * promote_entity_application runs.
 */
const EntityPending = () => {
  const { user, profile, isLoading, signOut } = useAuth();
  const navigate = useNavigate();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-neon-purple border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  // Not an applicant anymore → go home (RootRedirect decides the real home).
  if (!user || !profile?.entity_application) {
    return <Navigate to="/" replace />;
  }

  const isBrand = profile.entity_application === 'brand_pending';
  const entityLabel = isBrand ? 'Brand' : 'Media Hub';
  const appName = profile.entity_application_name || 'your organization';

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center px-4 py-8" style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 2rem)' }}>
      <Helmet>
        <title>Application Under Review — MIJEDU</title>
      </Helmet>

      <div className="fixed inset-0 overflow-hidden pointer-events-none -z-10">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-neon-purple/15 rounded-full blur-3xl" />
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-neon-pink/15 rounded-full blur-3xl" />
      </div>

      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="flex flex-col items-center mb-6"
      >
        <AdaptiveLogo size="w-20 h-20" />
      </motion.div>

      <motion.div
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="w-full max-w-md rounded-3xl border border-border/50 bg-card/60 backdrop-blur-xl p-6 shadow-xl text-center"
      >
        <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-neon-purple/20 to-neon-pink/20 flex items-center justify-center mb-4">
          <Clock className="w-7 h-7 text-neon-purple" />
        </div>
        <h1 className="text-xl font-bold text-foreground">Application under review</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Your <span className="font-semibold text-foreground">{entityLabel}</span> application
          for <span className="font-semibold text-foreground">{appName}</span> has been submitted.
          A super admin will review it before you get access to your storefront.
        </p>
        <div className="mt-4 px-4 py-3 rounded-2xl bg-muted/50 border border-border/50 text-xs text-muted-foreground">
          You'll be able to manage your {entityLabel.toLowerCase()} once your application is approved.
        </div>

        <div className="mt-6 flex flex-col gap-2">
          <Button
            variant="outline"
            className="w-full min-h-[44px]"
            onClick={() => navigate('/')}
          >
            <Home className="w-4 h-4 mr-2" />
            Back to Home
          </Button>
          <Button
            variant="ghost"
            className="w-full min-h-[44px] text-muted-foreground"
            onClick={async () => { await signOut(); navigate('/'); }}
          >
            <LogOut className="w-4 h-4 mr-2" />
            Sign out
          </Button>
        </div>
      </motion.div>
    </div>
  );
};

export default EntityPending;
