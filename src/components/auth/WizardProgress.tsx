interface Props { step: number; total: number; label: string }

const WizardProgress = ({ step, total, label }: Props) => (
  <div className="mb-6">
    <div className="flex items-center justify-between text-xs mb-2">
      <span className="font-medium text-primary">Step {step + 1} of {total}</span>
      <span className="text-muted-foreground">{label}</span>
    </div>
    <div className="h-1.5 w-full rounded-full bg-accent overflow-hidden" role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={step + 1}>
      <div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${((step + 1) / total) * 100}%` }} />
    </div>
  </div>
);

export default WizardProgress;
