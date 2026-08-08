import { motion } from 'framer-motion';
import { Link, Navigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { ArrowRight } from 'lucide-react';
import LandingNav from '@/components/marketing/LandingNav';
import LandingFooter from '@/components/marketing/LandingFooter';
import MarketingBackdrop from '@/components/marketing/MarketingBackdrop';
import { getSection } from '@/lib/marketingSections';

const EASE: [number, number, number, number] = [0.32, 0.72, 0, 1];

/**
 * Shared section detail template — one component powers all five section
 * pages (Campus Tribes, Global Bwalo Feed, Bwalo Market, AI Tutor,
 * Explore & Connect), populated from the marketingSections data array so
 * every page is pixel-consistent.
 */
const SectionDetailPage = ({ slug }: { slug: string }) => {
  const section = getSection(slug);
  if (!section) return <Navigate to="/welcome" replace />;

  const [lineOne, lineTwo] = section.headline;

  return (
    <div className="min-h-screen bg-[#090313] text-white antialiased overflow-x-hidden selection:bg-[#a855f7]/40">
      <Helmet>
        <title>{section.label} — Mijedu</title>
        <meta name="description" content={section.description} />
        <meta property="og:title" content={`${section.label} — Mijedu`} />
        <meta property="og:description" content={section.description} />
        <meta property="og:type" content="website" />
      </Helmet>

      <MarketingBackdrop />

      <div className="relative z-10">
        <LandingNav active={section.slug} />

        <main className="lg:grid lg:grid-cols-2">
          {/* Section image — full-bleed to page edge, stacked on top for mobile */}
          <motion.div
            initial={{ opacity: 0, scale: 1.04 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 1.1, ease: EASE }}
            className="relative order-first h-[400px] sm:h-[480px] lg:order-2 lg:h-auto lg:min-h-[620px]"
          >
            <div className="absolute inset-0 overflow-hidden lg:rounded-l-[2.5rem]">
              <img
                src={section.image}
                alt={section.imageAlt}
                className="h-full w-full object-cover object-top brightness-[0.94]"
                loading="eager"
              />
              {/* Soft blend into the page — light app screenshot kept readable */}
              <div className="absolute inset-0 bg-gradient-to-t from-[#0d0616]/35 via-transparent to-transparent lg:bg-gradient-to-r lg:from-[#0d0616]/40 lg:via-transparent lg:to-transparent" />
            </div>
          </motion.div>

          {/* Text column */}
          <div className="order-last flex items-center px-6 pb-16 pt-10 sm:px-10 lg:order-1 lg:px-16 lg:pb-24 lg:pt-40 xl:px-20">
            <motion.div
              initial={{ opacity: 0, y: 32, filter: 'blur(10px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              transition={{ duration: 0.9, ease: EASE }}
              className="w-full max-w-xl"
            >
              {/* Numbered eyebrow */}
              <span className="inline-flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.3em] text-[#b7a9c9]">
                <span className="bg-gradient-to-r from-[#a855f7] to-[#ec4899] bg-clip-text text-transparent">
                  {section.number}
                </span>
                <span className="h-px w-10 bg-gradient-to-r from-[#a855f7]/60 to-transparent" />
                {section.label}
              </span>

              {/* Two-line headline — line two in accent purple */}
              <h1 className="mt-7 text-5xl font-bold leading-[1.04] tracking-tight sm:text-6xl">
                {lineOne}{' '}
                <span className="bg-gradient-to-r from-[#c084fc] via-[#a855f7] to-[#f472b6] bg-clip-text text-transparent drop-shadow-[0_0_30px_rgba(168,85,247,0.35)]">
                  {lineTwo}
                </span>
              </h1>

              <p className="mt-6 text-lg leading-relaxed text-[#b7a9c9] sm:text-xl">
                {section.description}
              </p>

              {/* Feature bullets */}
              <ul className="mt-10 space-y-5">
                {section.bullets.map((b, i) => (
                  <motion.li
                    key={b.title}
                    initial={{ opacity: 0, y: 24 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.4 }}
                    transition={{ duration: 0.7, delay: 0.08 * i, ease: EASE }}
                    className="flex items-start gap-4"
                  >
                    <span className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#7c3aed]/20 ring-1 ring-[#a855f7]/30">
                      <b.icon className="h-5 w-5 text-[#c084fc]" strokeWidth={1.75} />
                    </span>
                    <span>
                      <span className="block font-semibold text-white">{b.title}</span>
                      <span className="mt-0.5 block text-sm text-[#b7a9c9]">{b.desc}</span>
                    </span>
                  </motion.li>
                ))}
              </ul>

              {/* Primary CTA — connects to the real app feature */}
              <motion.div
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.4 }}
                transition={{ duration: 0.7, delay: 0.3, ease: EASE }}
                className="mt-12"
              >
                <Link
                  to={section.ctaHref}
                  className="group inline-flex h-[54px] items-center gap-3 rounded-full bg-gradient-to-r from-[#7c3aed] via-[#8b5cf6] to-[#a855f7] pl-8 pr-2.5 text-base font-semibold text-white shadow-[0_0_45px_rgba(168,85,247,0.5)] transition-all duration-500 ease-premium hover:shadow-[0_0_70px_rgba(168,85,247,0.7)] active:scale-[0.98]"
                >
                  {section.ctaLabel}
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/20 transition-transform duration-500 group-hover:translate-x-1 group-hover:scale-105">
                    <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
                  </span>
                </Link>
              </motion.div>
            </motion.div>
          </div>
        </main>

        <LandingFooter />
      </div>
    </div>
  );
};

export default SectionDetailPage;
