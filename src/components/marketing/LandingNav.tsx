import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import AdaptiveLogo from '@/components/AdaptiveLogo';
import { marketingSections } from '@/lib/marketingSections';

const EASE: [number, number, number, number] = [0.32, 0.72, 0, 1];

const homeLink = { label: 'Home', path: '/welcome', key: 'home' };
const sectionLinks = marketingSections.map((s) => ({ label: s.label, path: s.path, key: s.slug }));

interface LandingNavProps {
  /** Currently open page: 'home' or a section slug. */
  active?: string;
}

/**
 * Shared marketing header — used by the welcome page and every section
 * detail page so the nav is pixel-identical everywhere.
 */
const LandingNav = ({ active = 'home' }: LandingNavProps) => {
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const go = (path: string) => {
    setMenuOpen(false);
    navigate(path);
  };

  const isActive = (key: string) => (active === 'home' ? key === 'home' : key === active);

  const desktopLink = (item: { label: string; path: string; key: string }) => (
    <Link
      key={item.key}
      to={item.path}
      className={`rounded-full px-4 py-2 text-sm font-medium transition-colors duration-300 ${
        isActive(item.key)
          ? 'bg-[#7c3aed]/25 text-white shadow-[inset_0_0_0_1px_rgba(168,85,247,0.35)]'
          : 'text-neutral-300 hover:bg-white/10 hover:text-white'
      }`}
    >
      {item.label}
    </Link>
  );

  const mobileLink = (item: { label: string; path: string; key: string }, index: number) => (
    <motion.button
      key={item.key}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.05 * index, ease: EASE }}
      onClick={() => go(item.path)}
      className={`rounded-2xl px-4 py-3 text-left text-base font-medium transition-colors ${
        isActive(item.key) ? 'bg-[#7c3aed]/25 text-white' : 'text-neutral-200 hover:bg-white/10 hover:text-white'
      }`}
    >
      {item.label}
    </motion.button>
  );

  return (
    <motion.header
      initial={{ opacity: 0, y: -24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.8, ease: EASE }}
      className="fixed top-4 left-1/2 z-50 w-[92%] max-w-6xl -translate-x-1/2"
    >
      <div className="flex items-center justify-between rounded-full border border-white/10 bg-white/[0.05] py-3 pl-5 pr-3 shadow-2xl shadow-black/40 backdrop-blur-xl">
        <Link to="/welcome" className="flex items-center gap-2.5" aria-label="Mijedu home">
          <AdaptiveLogo size="w-9 h-9" />
          <span className="text-lg font-bold tracking-tight bg-gradient-to-r from-[#c084fc] to-[#f472b6] bg-clip-text text-transparent">
            mijedu
          </span>
        </Link>

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary">
          {desktopLink(homeLink)}
          {sectionLinks.map(desktopLink)}
        </nav>

        <div className="flex items-center gap-2">
          <button
            onClick={() => go('/auth')}
            className="hidden rounded-full px-4 py-2 text-sm font-medium text-neutral-300 transition-colors duration-300 hover:text-white sm:block"
          >
            Log In
          </button>
          <button
            onClick={() => go('/auth')}
            className="group hidden items-center gap-2 rounded-full bg-gradient-to-r from-[#7c3aed] to-[#9333ea] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_0_28px_rgba(147,51,234,0.45)] transition-all duration-500 ease-premium hover:shadow-[0_0_40px_rgba(147,51,234,0.65)] active:scale-[0.97] sm:flex"
          >
            Sign Up
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/20 transition-transform duration-500 group-hover:translate-x-0.5">
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
            </span>
          </button>
          {/* Hamburger — morphs into an X */}
          <button
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Toggle menu"
            aria-expanded={menuOpen}
            className="relative flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-white/5 lg:hidden"
          >
            <span
              className={`absolute h-[2px] w-5 rounded-full bg-white transition-all duration-500 ease-premium ${
                menuOpen ? 'translate-y-0 rotate-45' : '-translate-y-[4px]'
              }`}
            />
            <span
              className={`absolute h-[2px] w-5 rounded-full bg-white transition-all duration-500 ease-premium ${
                menuOpen ? 'translate-y-0 -rotate-45' : 'translate-y-[4px]'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Mobile glass menu */}
      <AnimatePresence>
        {menuOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -8 }}
            transition={{ duration: 0.35, ease: EASE }}
            className="mt-3 overflow-hidden rounded-3xl border border-white/10 bg-[#120821]/90 p-4 shadow-2xl shadow-black/50 backdrop-blur-2xl lg:hidden"
          >
            <div className="flex flex-col gap-1">
              {[homeLink, ...sectionLinks].map((item, i) => mobileLink(item, i))}
              <motion.button
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.05 * ([homeLink, ...sectionLinks].length + 1), ease: EASE }}
                onClick={() => go('/auth')}
                className="mt-1 rounded-2xl px-4 py-3 text-left text-base font-medium text-neutral-200 transition-colors hover:bg-white/10 hover:text-white"
              >
                Log In
              </motion.button>
              <motion.button
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.05 * ([homeLink, ...sectionLinks].length + 2), ease: EASE }}
                onClick={() => go('/auth')}
                className="mt-2 flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#7c3aed] to-[#9333ea] px-4 py-3.5 text-base font-semibold text-white shadow-[0_0_30px_rgba(147,51,234,0.4)]"
              >
                Sign Up
                <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
              </motion.button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.header>
  );
};

export default LandingNav;
