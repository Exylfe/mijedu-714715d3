import { useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import AdaptiveLogo from '@/components/AdaptiveLogo';
import SignInForm from '@/components/portal/SignInForm';
import AccountTypePicker from '@/components/auth/AccountTypePicker';
import SignUpWizard from '@/components/auth/SignUpWizard';
import type { AccountKind } from '@/lib/signupValidation';

type View = 'landing' | 'signin' | 'pick' | 'wizard';

const Portal = () => {
  const [params] = useSearchParams();
  const initial = params.get('mode');
  const [view, setView] = useState<View>(initial === 'signin' ? 'signin' : initial === 'signup' ? 'pick' : 'landing');
  const [kind, setKind] = useState<AccountKind | null>(null);

  const title = { landing: 'Welcome to MIJEDU', signin: 'Sign in', pick: 'Create your account', wizard: '' }[view];
  const sub = {
    landing: 'Your campus, online.',
    signin: 'One sign-in for students, brands and media hubs.',
    pick: 'Choose the type of account you need.',
    wizard: '',
  }[view];

  return (
    <div className="min-h-screen bg-muted flex flex-col items-center px-4 py-8" style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 2rem)' }}>
      <Helmet>
        <title>MIJEDU — Sign in or create an account</title>
        <meta name="description" content="Sign in to MIJEDU or create a Student, Brand or Media Hub account." />
      </Helmet>

      <Link to="/welcome" className="flex items-center gap-2 mb-6" aria-label="MIJEDU home">
        <AdaptiveLogo size="w-10 h-10" />
        <span className="text-lg font-bold tracking-tight text-foreground">MIJEDU</span>
      </Link>

      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-sm">
        {view !== 'landing' && view !== 'wizard' && (
          <button type="button" onClick={() => setView('landing')} className="mb-4 -ml-1 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground min-h-[44px]">
            <ArrowLeft className="w-4 h-4" /> Back
          </button>
        )}
        {title && (
          <div className="mb-6">
            <h1 className="text-2xl font-semibold text-foreground">{title}</h1>
            <p className="text-sm text-muted-foreground mt-1">{sub}</p>
          </div>
        )}

        {view === 'landing' && (
          <div className="space-y-3">
            <Button className="w-full min-h-[48px]" onClick={() => setView('signin')}>Sign In</Button>
            <Button variant="outline" className="w-full min-h-[48px]" onClick={() => setView('pick')}>Create Account</Button>
          </div>
        )}

        {view === 'signin' && (
          <>
            <SignInForm />
            <p className="mt-6 text-center text-sm text-muted-foreground">
              New to MIJEDU?{' '}
              <button type="button" className="font-medium text-primary hover:underline" onClick={() => setView('pick')}>Create an account</button>
            </p>
          </>
        )}

        {view === 'pick' && (
          <>
            <AccountTypePicker value={kind} onChange={setKind} />
            <Button className="w-full min-h-[48px] mt-6" disabled={!kind} onClick={() => setView('wizard')}>Continue</Button>
            <p className="mt-6 text-center text-sm text-muted-foreground">
              Already have an account?{' '}
              <button type="button" className="font-medium text-primary hover:underline" onClick={() => setView('signin')}>Sign in</button>
            </p>
          </>
        )}

        {view === 'wizard' && kind && <SignUpWizard kind={kind} onExit={() => setView('pick')} />}
      </div>
    </div>
  );
};

export default Portal;
