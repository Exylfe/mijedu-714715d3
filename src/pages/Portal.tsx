import { useState } from 'react';
import { motion } from 'framer-motion';
import { Helmet } from 'react-helmet-async';
import { cn } from '@/lib/utils';
import AdaptiveLogo from '@/components/AdaptiveLogo';
import PortalTabs, { PortalKind } from '@/components/portal/PortalTabs';
import StudentTab from '@/components/portal/StudentTab';
import CorporateTab from '@/components/portal/CorporateTab';
import SignInForm from '@/components/portal/SignInForm';

type Mode = 'signin' | 'signup';

const Portal = () => {
  const [mode, setMode] = useState<Mode>('signin');
  const [tab, setTab] = useState<PortalKind>('student');

  return (
    <div className="min-h-screen bg-background flex flex-col items-center px-4 py-8" style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 2rem)' }}>
      <Helmet>
        <title>MIJEDU Portal — Sign In or Sign Up</title>
        <meta name="description" content="Sign in to MIJEDU as a Student, Brand, or Media Hub, or apply for a Brand/Media account." />
      </Helmet>

      <div className="fixed inset-0 overflow-hidden pointer-events-none -z-10">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-neon-purple/15 rounded-full blur-3xl" />
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-neon-pink/15 rounded-full blur-3xl" />
      </div>

      <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex flex-col items-center mb-6">
        <AdaptiveLogo size="w-24 h-24" />
        <h1 className="mt-3 text-3xl font-bold gradient-text">MIJEDU</h1>
        <p className="text-sm text-muted-foreground">Campus network · one account for everyone</p>
      </motion.div>

      <motion.div
        initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
        className="w-full max-w-md rounded-3xl border border-border/50 bg-card/60 backdrop-blur-xl p-5 shadow-xl"
      >
        {/* One shared Sign In / Sign Up switch for ALL user types — role is
            resolved post-auth, never chosen at login. */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-muted/50 border border-border/50 mb-5">
          {(['signin', 'signup'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={cn(
                'min-h-[44px] rounded-xl text-sm font-medium transition-all',
                mode === m
                  ? 'bg-gradient-to-r from-primary to-secondary text-primary-foreground shadow-md'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {m === 'signin' ? 'Sign In' : 'Create Account'}
            </button>
          ))}
        </div>

        {mode === 'signin' ? (
          <SignInForm />
        ) : (
          <>
            <PortalTabs value={tab} onChange={setTab} />
            <div className="mt-5">
              {tab === 'student' && <StudentTab />}
              {tab === 'brand' && <CorporateTab portal="brand" />}
              {tab === 'media' && <CorporateTab portal="media" />}
            </div>
          </>
        )}
      </motion.div>
    </div>
  );
};

export default Portal;
