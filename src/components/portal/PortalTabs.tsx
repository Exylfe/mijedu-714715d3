import { cn } from '@/lib/utils';

export type PortalKind = 'student' | 'brand' | 'media';

interface PortalTabsProps {
  value: PortalKind;
  onChange: (v: PortalKind) => void;
}

const TABS: { id: PortalKind; label: string; emoji: string }[] = [
  { id: 'student', label: 'Student', emoji: '🎓' },
  { id: 'brand', label: 'Brand', emoji: '🏢' },
  { id: 'media', label: 'Media Hub', emoji: '📻' },
];

export const PortalTabs = ({ value, onChange }: PortalTabsProps) => (
  <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-muted/50 border border-border/50">
    {TABS.map((t) => (
      <button
        key={t.id}
        type="button"
        onClick={() => onChange(t.id)}
        className={cn(
          'min-h-[44px] rounded-xl text-sm font-medium transition-all flex items-center justify-center gap-1.5',
          value === t.id
            ? 'bg-gradient-to-r from-primary to-secondary text-primary-foreground shadow-md'
            : 'text-muted-foreground hover:text-foreground',
        )}
      >
        <span className="text-base leading-none">{t.emoji}</span>
        <span>{t.label}</span>
      </button>
    ))}
  </div>
);

export default PortalTabs;
