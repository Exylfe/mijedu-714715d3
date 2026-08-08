import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, ShieldCheck } from 'lucide-react';
import AdaptiveLogo from '@/components/AdaptiveLogo';

const EASE: [number, number, number, number] = [0.32, 0.72, 0, 1];

// Marketing contact — pre-login support route is gated, so point at email.
const CONTACT_EMAIL = 'help@mijedu.app';

// Compact terms summary (mirrors the in-app Community Terms).
const guidelines = [
  'Real identity & respect — Mijedu is built for verified Malawian students.',
  'No harassment, hate speech, exam-cheating, scams, plagiarism or illegal content.',
  'Bwalo Market sellers must list real products and honour stated prices.',
  'Your data is handled in line with the Malawi Data Protection Act.',
  'Sharing credentials, impersonation or abusing verification leads to suspension.',
];

/** Shared marketing footer — used by the welcome page and all section pages. */
const LandingFooter = () => {
  const navigate = useNavigate();
  const [showTerms, setShowTerms] = useState(false);
  const go = (path: string) => navigate(path);
  const scrollToTerms = () => setShowTerms((v) => !v);

  return (
    <footer className="border-t border-white/10 bg-[#0a0511]">
      <div className="mx-auto max-w-6xl px-6 py-16">
        <div className="grid gap-10 md:grid-cols-[1.5fr_1fr_1fr]">
          <div>
            <div className="flex items-center gap-2.5">
              <AdaptiveLogo size="w-8 h-8" />
              <span className="text-lg font-bold bg-gradient-to-r from-[#c084fc] to-[#f472b6] bg-clip-text text-transparent">
                mijedu
              </span>
            </div>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-[#b7a9c9]">
              An education-focused social platform uniting Malawian students through campus
              tribes, the Global Bwalo feed, and the Bwalo Market.
            </p>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-white">Product</h4>
            <ul className="mt-4 space-y-3 text-sm text-[#b7a9c9]">
              <li><button onClick={() => go('/auth')} className="transition-colors hover:text-white">Sign up</button></li>
              <li><button onClick={() => go('/auth')} className="transition-colors hover:text-white">Log in</button></li>
              <li><button onClick={() => go('/welcome')} className="transition-colors hover:text-white">Home</button></li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-white">Company</h4>
            <ul className="mt-4 space-y-3 text-sm text-[#b7a9c9]">
              <li><button onClick={scrollToTerms} className="transition-colors hover:text-white">Community Terms</button></li>
              <li>
                <a href={`mailto:${CONTACT_EMAIL}`} className="transition-colors hover:text-white">
                  Contact
                </a>
              </li>
              <li><button onClick={() => go('/about')} className="transition-colors hover:text-white">Our mission</button></li>
            </ul>
          </div>
        </div>

        {/* Terms accordion */}
        <AnimatePresence>
          {showTerms && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.4, ease: EASE }}
              className="mt-10 overflow-hidden rounded-3xl border border-white/10 bg-white/[0.03] p-7"
            >
              <h4 className="flex items-center gap-2 text-sm font-semibold text-white">
                <ShieldCheck className="h-4 w-4 text-[#c084fc]" strokeWidth={1.5} />
                Community Terms highlights
              </h4>
              <ul className="mt-4 space-y-2.5 text-sm text-[#b7a9c9]">
                {guidelines.map((g) => (
                  <li key={g} className="flex gap-2.5">
                    <span className="text-[#f472b6]">•</span>
                    <span>{g}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-xs text-[#8b7fa3]">
                Full terms are presented in-app at signup. By using Mijedu you agree to them.
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-white/10 pt-6 text-xs text-[#8b7fa3] sm:flex-row">
          <p>© {new Date().getFullYear()} Mijedu. Made with ♥ in Malawi.</p>
          <button
            onClick={scrollToTerms}
            className="flex items-center gap-1.5 transition-colors hover:text-neutral-300"
          >
            Community Terms
            <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-500 ${showTerms ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>
    </footer>
  );
};

export default LandingFooter;
