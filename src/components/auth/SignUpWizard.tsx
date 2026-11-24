import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Eye, EyeOff, Loader2, AlertCircle, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';
import WizardProgress from './WizardProgress';
import {
  AccountKind, STEPS, cleanStudentId,
  validateEmail, validateNickname, validateOrgName, validatePassword,
} from '@/lib/signupValidation';

interface TribeOption { id: string; name: string; type: string }

const FORMAT_MISMATCH = 'This Student ID does not match the format used by your college. Check it, or leave it empty and add it later.';
const DUPLICATE_ID = 'This Student ID is already registered to an active account.';

const YEARS = [
  { v: '1', l: 'Year 1' }, { v: '2', l: 'Year 2' }, { v: '3', l: 'Year 3' }, { v: '4', l: 'Year 4+' },
];

interface Props { kind: AccountKind; onExit: () => void }

const SignUpWizard = ({ kind, onExit }: Props) => {
  const navigate = useNavigate();
  const steps = STEPS[kind];
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submitted = useRef(false);
  const [showPwd, setShowPwd] = useState(false);
  const [tribes, setTribes] = useState<TribeOption[]>([]);
  const [f, setF] = useState({
    nickname: '', orgName: '', tribe_id: '', year: '', student_id: '',
    email: '', password: '', confirm: '',
  });
  const set = (k: keyof typeof f) => (v: string) => { setF((s) => ({ ...s, [k]: v })); setError(null); };

  useEffect(() => {
    if (kind !== 'student') return;
    supabase.from('tribes').select('id,name,type').eq('is_visible', true).eq('type', 'college').order('name')
      .then(({ data }) => data && setTribes(data));
  }, [kind]);

  const name = steps[step];
  const isLast = step === steps.length - 1;

  // Validate the current step; returns an error message or null.
  const validate = async (): Promise<string | null> => {
    switch (name) {
      case 'About you': return validateNickname(f.nickname);
      case 'Organisation':
      case 'Media hub': return validateOrgName(f.orgName);
      case 'College': return f.tribe_id ? null : 'Choose your college';
      case 'Year of study': return f.year ? null : 'Choose your year of study';
      case 'Student ID': {
        const id = cleanStudentId(f.student_id);
        if (!id) return null;
        const { data: ok, error: e } = await supabase.rpc('validate_id_against_masks' as any, { _tribe_id: f.tribe_id, _student_id: id });
        if (e) return e.message;
        if (!ok) return FORMAT_MISMATCH;
        const { data: taken } = await supabase.rpc('profile_id_taken', { _tribe_id: f.tribe_id, _student_id: id });
        return taken ? DUPLICATE_ID : null;
      }
      case 'Account security': return validateEmail(f.email) || validatePassword(f.password, f.confirm);
      default: return null;
    }
  };

  const submit = async () => {
    if (submitted.current) return;
    submitted.current = true;
    const redirect = `${window.location.origin}/`;
    const email = f.email.trim().toLowerCase();
    const data = kind === 'student'
      ? (() => {
          const tribe = tribes.find((t) => t.id === f.tribe_id);
          return {
            nickname: f.nickname.trim(), tribe: tribe?.name, tribe_id: f.tribe_id,
            tribe_type: tribe?.type ?? 'college', year_of_study: parseInt(f.year, 10),
            student_id_number: cleanStudentId(f.student_id), portal_type: 'student',
          };
        })()
      : { nickname: f.orgName.trim(), portal_type: kind, entity_application_name: f.orgName.trim() };

    const { data: res, error: e } = await supabase.auth.signUp({ email, password: f.password, options: { emailRedirectTo: redirect, data } });
    if (e) {
      submitted.current = false;
      if (/already registered/i.test(e.message)) setError('This email is already registered. Please sign in instead.');
      else if (/duplicate|unique/i.test(e.message)) setError(DUPLICATE_ID);
      else setError(e.message);
      return;
    }
    if (!res.session) {
      toast.success('Check your email to confirm your account');
      navigate('/check-email', { state: { email } });
      return;
    }
    toast.success(kind === 'student' ? 'Welcome to MIJEDU!' : 'Application submitted for review');
    navigate('/', { replace: true });
  };

  const next = async () => {
    setBusy(true);
    try {
      const msg = await validate();
      if (msg) { setError(msg); return; }
      if (isLast) await submit();
      else setStep((s) => s + 1);
    } finally { setBusy(false); }
  };

  const back = () => { setError(null); if (step === 0) onExit(); else setStep((s) => s - 1); };

  const tribeName = tribes.find((t) => t.id === f.tribe_id)?.name;
  const kindLabel = kind === 'student' ? 'Student' : kind === 'brand' ? 'Brand' : 'Media Hub';

  const copy: Record<string, [string, string]> = {
    'About you': ['What should we call you?', 'Your nickname is public. Your real details stay private.'],
    'Organisation': ['Tell us about your brand', 'Use the name students will recognise.'],
    'Media hub': ['Name your media hub', 'For example a campus radio station or news page.'],
    'College': ['Choose your college', 'This places you in your campus tribe.'],
    'Year of study': ['Which year are you in?', 'Used for your profile badge.'],
    'Student ID': ['Add your Student ID', 'Optional — you can add it later in Settings. Only you and admins can see it.'],
    'Account security': ['Secure your account', 'You will sign in with this email and password.'],
    'Review': ['Check your details', kind === 'student' ? 'Create your account when everything looks right.' : 'An admin reviews applications before your hub goes live.'],
  };

  return (
    <form onSubmit={(e) => { e.preventDefault(); if (!busy) next(); }} noValidate>
      <WizardProgress step={step} total={steps.length} label={name} />
      <div key={name} className="animate-fade-in">
        <h2 className="text-xl font-semibold text-foreground">{copy[name][0]}</h2>
        <p className="text-sm text-muted-foreground mt-1 mb-5">{copy[name][1]}</p>

        {error && (
          <Alert variant="destructive" className="mb-4">
            <AlertCircle className="w-4 h-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <div className="space-y-4">
          {name === 'About you' && (
            <Field id="nick" label="Nickname">
              <Input id="nick" autoFocus value={f.nickname} maxLength={32} onChange={(e) => set('nickname')(e.target.value)} placeholder="How others will see you" />
            </Field>
          )}
          {(name === 'Organisation' || name === 'Media hub') && (
            <Field id="org" label={kind === 'brand' ? 'Organisation name' : 'Media hub name'}>
              <Input id="org" autoFocus value={f.orgName} maxLength={80} onChange={(e) => set('orgName')(e.target.value)} placeholder={kind === 'brand' ? 'e.g. Tasty Treats Ltd' : 'e.g. Campus Radio 88.1'} />
            </Field>
          )}
          {name === 'College' && (
            <div className="grid gap-2 max-h-72 overflow-y-auto pr-1">
              {tribes.length === 0 && <p className="text-sm text-muted-foreground">Loading colleges…</p>}
              {tribes.map((t) => (
                <ChoiceButton key={t.id} active={f.tribe_id === t.id} onClick={() => set('tribe_id')(t.id)}>{t.name}</ChoiceButton>
              ))}
            </div>
          )}
          {name === 'Year of study' && (
            <div className="grid grid-cols-2 gap-2">
              {YEARS.map((y) => <ChoiceButton key={y.v} active={f.year === y.v} onClick={() => set('year')(y.v)}>{y.l}</ChoiceButton>)}
            </div>
          )}
          {name === 'Student ID' && (
            <Field id="sid" label="Student ID number (optional)">
              <Input id="sid" autoFocus value={f.student_id} autoCapitalize="characters" className="font-mono tracking-wider"
                onChange={(e) => set('student_id')(e.target.value.toUpperCase())} placeholder="e.g. ABCD1234" />
            </Field>
          )}
          {name === 'Account security' && (
            <>
              <Field id="em" label="Email">
                <Input id="em" type="email" autoComplete="email" value={f.email} onChange={(e) => set('email')(e.target.value)} />
              </Field>
              <Field id="pw" label="Password">
                <div className="relative">
                  <Input id="pw" type={showPwd ? 'text' : 'password'} autoComplete="new-password" value={f.password} onChange={(e) => set('password')(e.target.value)} className="pr-11" />
                  <button type="button" onClick={() => setShowPwd((s) => !s)} aria-label={showPwd ? 'Hide password' : 'Show password'}
                    className="absolute right-0 top-0 h-full w-11 flex items-center justify-center text-muted-foreground">
                    {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-xs text-muted-foreground mt-1">At least 6 characters.</p>
              </Field>
              <Field id="pw2" label="Confirm password">
                <Input id="pw2" type={showPwd ? 'text' : 'password'} autoComplete="new-password" value={f.confirm} onChange={(e) => set('confirm')(e.target.value)} />
              </Field>
            </>
          )}
          {name === 'Review' && (
            <dl className="rounded-xl border border-border bg-muted divide-y divide-border text-sm">
              <Row k="Account type" v={kindLabel} />
              {kind === 'student' ? (
                <>
                  <Row k="Nickname" v={f.nickname.trim()} />
                  <Row k="College" v={tribeName ?? '—'} />
                  <Row k="Year" v={YEARS.find((y) => y.v === f.year)?.l ?? '—'} />
                  <Row k="Student ID" v={cleanStudentId(f.student_id) || 'Add later'} />
                </>
              ) : <Row k="Name" v={f.orgName.trim()} />}
              <Row k="Email" v={f.email.trim()} />
            </dl>
          )}
        </div>
      </div>

      <div className="flex gap-3 mt-6">
        <Button type="button" variant="outline" onClick={back} disabled={busy} className="min-h-[44px]">
          <ArrowLeft className="w-4 h-4" /> Back
        </Button>
        <Button type="submit" disabled={busy} className="flex-1 min-h-[44px]">
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : isLast ? (kind === 'student' ? 'Create account' : 'Submit application') : 'Continue'}
        </Button>
      </div>
    </form>
  );
};

const Field = ({ id, label, children }: { id: string; label: string; children: React.ReactNode }) => (
  <div className="space-y-1.5"><Label htmlFor={id}>{label}</Label>{children}</div>
);

const ChoiceButton = ({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) => (
  <button type="button" onClick={onClick} aria-pressed={active}
    className={cn('min-h-[44px] rounded-lg border px-3 py-2.5 text-left text-sm transition-colors',
      active ? 'border-primary bg-accent text-accent-foreground font-medium' : 'border-border bg-card hover:border-primary/40')}>
    {children}
  </button>
);

const Row = ({ k, v }: { k: string; v: string }) => (
  <div className="flex justify-between gap-4 px-4 py-3"><dt className="text-muted-foreground">{k}</dt><dd className="font-medium text-right break-all">{v}</dd></div>
);

export default SignUpWizard;
