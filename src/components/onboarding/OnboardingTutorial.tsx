import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Sparkles, Users, Store, GraduationCap, Clapperboard, IdCard, ArrowRight, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { registerBackHandler } from '@/lib/backInterceptor';

export type OnboardingStep = {
  icon: typeof Sparkles;
  title: string;
  body: string;
};

const steps: OnboardingStep[] = [
  {
    icon: Sparkles,
    title: 'Welcome to MIJEDU',
    body: 'Your campus, online — one place for your tribe, your market and your study tools.',
  },
  {
    icon: Users,
    title: 'Your Tribe',
    body: "Your Tribe is your university's private space. Official announcements, notes and student discussions all live here.",
  },
  {
    icon: Store,
    title: 'Bwalo Market',
    body: 'A marketplace only for verified students on your campus. Buy and sell safely with people you actually study with.',
  },
  {
    icon: GraduationCap,
    title: 'AI Tutor',
    body: 'Upload your course documents and ask questions about them. You get 3 free questions a day.',
  },
  {
    icon: Clapperboard,
    title: 'Reels & Chat Rooms',
    body: 'Short campus videos live in Reels, and every post can turn into a live Chat Room conversation.',
  },
];

interface Props {
  /** Called when the flow ends (finish or skip). */
  onClose: (completed: boolean) => void;
  /** Where the final call-to-action should send the user. */
  ctaLabel: string;
  ctaPath: string;
  ctaIcon?: typeof Sparkles;
}

const OnboardingTutorial = ({ onClose, ctaLabel, ctaPath, ctaIcon }: Props) => {
  const navigate = useNavigate();
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const total = steps.length + 1; // + final action screen
  const isFinal = index === total - 1;

  const go = (next: number) => {
    if (next < 0 || next >= total) return;
    setDirection(next > index ? 1 : -1);
    setIndex(next);
  };

  // Android hardware back: step backwards, or close on the first screen.
  useEffect(() => {
    return registerBackHandler(() => {
      if (index > 0) {
        go(index - 1);
      } else {
        onClose(false);
      }
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  // Browser back while the overlay is open should dismiss it, not leave the page.
  useEffect(() => {
    window.history.pushState({ onboarding: true }, '');
    const handler = () => onClose(false);
    window.addEventListener('popstate', handler);
    return () => window.removeEventListener('popstate', handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finish = (path?: string) => {
    onClose(true);
    if (path) navigate(path);
  };

  const CtaIcon = ctaIcon ?? IdCard;
  const step = steps[index];
  const Icon = isFinal ? CtaIcon : step.icon;

  return (
    <div
      className="fixed inset-0 z-[120] bg-background flex flex-col"
      style={{
        paddingTop: 'env(safe-area-inset-top)',
        paddingBottom: 'max(1rem, env(safe-area-inset-bottom))',
      }}
      role="dialog"
      aria-modal="true"
      aria-label="MIJEDU tutorial"
    >
      {/* Ambient brand glow */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="absolute -top-24 left-1/2 -translate-x-1/2 w-[36rem] h-[24rem] rounded-full"
          style={{ background: 'radial-gradient(closest-side, hsl(var(--primary) / 0.18), transparent 72%)' }}
        />
        <div
          className="absolute bottom-0 right-[-10%] w-[26rem] h-[22rem] rounded-full"
          style={{ background: 'radial-gradient(closest-side, hsl(var(--secondary) / 0.16), transparent 72%)' }}
        />
      </div>

      {/* Top bar */}
      <div className="relative flex items-center justify-between px-4 py-3">
        {index > 0 ? (
          <button
            onClick={() => go(index - 1)}
            aria-label="Previous step"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
        ) : (
          <span className="min-h-[44px] min-w-[44px]" />
        )}
        <button
          onClick={() => onClose(true)}
          className="min-h-[44px] px-3 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          Skip
        </button>
      </div>

      {/* Slides */}
      <div className="relative flex-1 overflow-hidden">
        <AnimatePresence mode="wait" custom={direction}>
          <motion.div
            key={index}
            custom={direction}
            initial={{ opacity: 0, x: direction * 60 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: direction * -60 }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.2}
            onDragEnd={(_, info) => {
              if (info.offset.x < -80) go(index + 1);
              else if (info.offset.x > 80) go(index - 1);
            }}
            className="absolute inset-0 flex flex-col items-center justify-center text-center px-8"
          >
            <div className="w-24 h-24 rounded-3xl bg-gradient-to-br from-primary to-secondary p-[2px] mb-8">
              <div className="w-full h-full rounded-3xl bg-background flex items-center justify-center">
                <Icon className="w-10 h-10 text-primary" strokeWidth={1.8} />
              </div>
            </div>

            <h2 className="text-2xl font-bold gradient-text mb-3 max-w-xs">
              {isFinal ? 'One last thing' : step.title}
            </h2>
            <p className="text-sm text-muted-foreground leading-relaxed max-w-sm">
              {isFinal
                ? `Set yourself up properly — ${ctaLabel.toLowerCase()} so the rest of MIJEDU unlocks for you.`
                : step.body}
            </p>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Progress + actions */}
      <div className="relative px-6 space-y-5">
        <div className="flex items-center justify-center gap-2">
          {Array.from({ length: total }).map((_, i) => (
            <button
              key={i}
              onClick={() => go(i)}
              aria-label={`Go to step ${i + 1}`}
              className="p-2"
            >
              <span
                className={`block rounded-full transition-all ${
                  i === index ? 'w-6 h-1.5 bg-primary' : 'w-1.5 h-1.5 bg-muted-foreground/40'
                }`}
              />
            </button>
          ))}
        </div>

        {isFinal ? (
          <div className="space-y-2">
            <Button
              onClick={() => finish(ctaPath)}
              className="w-full min-h-[48px] bg-gradient-to-r from-primary to-secondary text-white hover:opacity-90"
            >
              <CtaIcon className="w-4 h-4 mr-2" />
              {ctaLabel}
            </Button>
            <Button
              variant="ghost"
              onClick={() => finish()}
              className="w-full min-h-[44px] text-muted-foreground"
            >
              Maybe later
            </Button>
          </div>
        ) : (
          <Button
            onClick={() => go(index + 1)}
            className="w-full min-h-[48px] bg-gradient-to-r from-primary to-secondary text-white hover:opacity-90"
          >
            Continue
            <ArrowRight className="w-4 h-4 ml-2" />
          </Button>
        )}
      </div>
    </div>
  );
};

export default OnboardingTutorial;
