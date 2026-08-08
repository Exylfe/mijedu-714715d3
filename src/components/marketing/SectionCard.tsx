import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import type { MarketingSection } from '@/lib/marketingSections';

const EASE: [number, number, number, number] = [0.32, 0.72, 0, 1];

/**
 * Home-page section card. Every card is identical in size regardless of
 * content length — text is clamped and the arrow sits on a fixed baseline.
 */
const SectionCard = ({ section, index }: { section: MarketingSection; index: number }) => (
  <motion.div
    initial={{ opacity: 0, y: 40, filter: 'blur(8px)' }}
    whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
    viewport={{ once: true, amount: 0.2 }}
    transition={{ duration: 0.8, delay: (index % 3) * 0.1, ease: EASE }}
    className="h-full"
  >
    <Link
      to={section.path}
      className="group relative flex h-full flex-col rounded-[2rem] p-1.5 ring-1 ring-white/10 bg-white/[0.04] transition-all duration-700 ease-premium hover:-translate-y-1 hover:ring-white/20 hover:shadow-[0_20px_70px_rgba(0,0,0,0.45)]"
      aria-label={`Open ${section.label}`}
    >
      <div className="relative flex h-full flex-col rounded-[calc(2rem-0.375rem)] bg-gradient-to-b from-[#160928] to-[#120421] p-7">
        {/* Icon badge — rounded-square, soft purple */}
        <div className={`mb-6 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${section.gradient} shadow-lg shadow-black/40 transition-transform duration-500 group-hover:scale-105`}>
          <section.icon className="h-6 w-6 text-white" strokeWidth={1.5} />
        </div>

        <h3 className="text-xl font-semibold text-white">{section.label}</h3>
        <p className="mt-2.5 line-clamp-2 text-sm leading-relaxed text-[#b7a9c9]">{section.cardDesc}</p>

        {/* Arrow — pinned to a consistent baseline so all cards stay equal */}
        <span className="mt-auto flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/5 transition-all duration-500 group-hover:bg-[#7c3aed]/25 group-hover:border-[#a855f7]/40">
          <ChevronRight className="h-4 w-4 text-[#c084fc] transition-transform duration-500 group-hover:translate-x-0.5" strokeWidth={2} />
        </span>

        {/* Hover sheen */}
        <div className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 transition-opacity duration-700 group-hover:opacity-100 bg-[radial-gradient(600px_circle_at_20%_0%,rgba(147,51,234,0.12),transparent_45%)]" />
      </div>
    </Link>
  </motion.div>
);

export default SectionCard;
