import { GraduationCap, Store, Radio, Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { AccountKind } from '@/lib/signupValidation';

const TYPES: { kind: AccountKind; title: string; text: string; icon: typeof Store }[] = [
  { kind: 'student', title: 'Student', text: 'Join your campus tribe, learn with the AI Tutor and trade on Bwalo.', icon: GraduationCap },
  { kind: 'brand', title: 'Brand', text: 'Reach students with products and offers. Reviewed before going live.', icon: Store },
  { kind: 'media', title: 'Media Hub', text: 'Run a campus media page — radio, news or creators. Reviewed first.', icon: Radio },
];

interface Props { value: AccountKind | null; onChange: (k: AccountKind) => void }

const AccountTypePicker = ({ value, onChange }: Props) => (
  <div className="space-y-3" role="radiogroup" aria-label="Account type">
    {TYPES.map(({ kind, title, text, icon: Icon }) => {
      const active = value === kind;
      return (
        <button
          key={kind}
          type="button"
          role="radio"
          aria-checked={active}
          onClick={() => onChange(kind)}
          className={cn(
            'w-full flex items-start gap-3 rounded-xl border p-4 text-left transition-colors min-h-[44px]',
            active ? 'border-primary bg-accent' : 'border-border bg-card hover:border-primary/40',
          )}
        >
          <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-lg', active ? 'bg-primary text-primary-foreground' : 'bg-accent text-primary')}>
            <Icon className="h-5 w-5" />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block font-semibold text-foreground">{title}</span>
            <span className="block text-sm text-muted-foreground mt-0.5">{text}</span>
          </span>
          <span className={cn('mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border', active ? 'border-primary bg-primary text-primary-foreground' : 'border-input')}>
            {active && <Check className="h-3 w-3" />}
          </span>
        </button>
      );
    })}
  </div>
);

export default AccountTypePicker;
