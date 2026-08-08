import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Sparkles,
  Users,
  GraduationCap,
  Flame,
  Zap,
  ShieldCheck,
  Play,
  Store,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import LandingNav from '@/components/marketing/LandingNav';
import LandingFooter from '@/components/marketing/LandingFooter';
import MarketingBackdrop from '@/components/marketing/MarketingBackdrop';
import SectionCard from '@/components/marketing/SectionCard';
import { marketingSections } from '@/lib/marketingSections';
import { supabase } from '@/integrations/supabase/client';
import heroImage from '@/assets/demo/welcome-hero.png';

const EASE: [number, number, number, number] = [0.32, 0.72, 0, 1];

const fadeUp = {
  initial: { opacity: 0, y: 40, filter: 'blur(8px)' },
  whileInView: { opacity: 1, y: 0, filter: 'blur(0px)' },
  viewport: { once: true, amount: 0.2 },
  transition: { duration: 0.8, ease: EASE },
};

interface HomeStats {
  students: number;
  tribes: number;
  posts: number;
}

const statBlocks = [
  { key: 'students', label: 'Active Students', fallback: '0', icon: Users },
  { key: 'tribes', label: 'Campus Tribes', fallback: '0', icon: GraduationCap },
  { key: 'posts', label: 'Posts & Reactions', fallback: '0', icon: Flame },
  { key: 'always', label: 'Always Connected', fallback: '24/7', icon: Zap },
] as const;

const Welcome = () => {
  const navigate = useNavigate();
  const [stats, setStats] = useState<HomeStats>({ students: 0, tribes: 0, posts: 0 });

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [studentsRes, tribesRes, postsRes] = await Promise.all([
          supabase.from('profiles').select('id', { count: 'exact', head: true }),
          supabase
            .from('tribes')
            .select('id', { count: 'exact', head: true })
            .eq('is_visible', true),
          supabase.from('posts').select('id', { count: 'exact', head: true }),
        ]);
        if (!active) return;
        setStats({
          students: studentsRes.count ?? 0,
          tribes: tribesRes.count ?? 0,
          posts: postsRes.count ?? 0,
        });
      } catch {
        // Keep the static fallbacks; the stats bar still renders.
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const formatNumber = (n: number) =>
    n >= 1000 ? `${(n / 1000).toFixed(n % 1000 ? 1 : 0)}k` : String(n);

  const goAuth = () => navigate('/auth');
  const scrollToSections = () =>
    document.getElementById('sections')?.scrollIntoView({ behavior: 'smooth' });

  const statValue = (key: (typeof statBlocks)[number]['key']) => {
    if (key === 'always') return '24/7';
    return stats[key] > 0 ? formatNumber(stats[key]) : '—';
  };

  return (
    <div className="min-h-screen bg-[#090313] text-white antialiased overflow-x-hidden selection:bg-[#a855f7]/40">
      <Helmet>
        <title>Mijedu — Malawi’s student super-app</title>
        <meta
          name="description"
          content="Mijedu is Malawi's education-focused social platform. Join your campus tribe, share on the Global Bwalo feed, and shop the Bwalo Market — in seconds, no ID upload required."
        />
        <link rel="canonical" href="https://mijedumw.pages.dev/welcome" />
        <meta property="og:title" content="Mijedu — Your Campus. Your Tribe. Your Voice." />
        <meta
          property="og:description"
          content="Join Malawian students in safe campus tribes, the Global Bwalo feed, and the Bwalo Market."
        />
        <meta property="og:type" content="website" />
      </Helmet>

      <MarketingBackdrop />

      <div className="relative z-10">
        <LandingNav active="home" />

        <main>
          {/* ── Hero ─────────────────────────────────────────────────── */}
          <section className="relative mx-auto grid max-w-7xl items-center gap-16 px-6 pt-36 pb-20 sm:pt-40 sm:pb-24 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10 lg:px-10">
            {/* Left column */}
            <motion.div
              initial={{ opacity: 0, y: 32, filter: 'blur(10px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              transition={{ duration: 0.9, ease: EASE }}
            >
              <span className="inline-flex items-center gap-2 rounded-full border border-[#a855f7]/30 bg-[#8b5cf6]/15 px-4 py-2 text-xs font-medium tracking-wide text-[#d8c4f7] shadow-[0_0_24px_rgba(139,92,246,0.25)] backdrop-blur-md">
                <Sparkles className="h-3.5 w-3.5 text-[#f472b6]" strokeWidth={1.5} />
                Welcome to Bwalo
              </span>

              <h1 className="mt-8 text-5xl font-bold leading-[1.06] tracking-tight sm:text-6xl lg:text-7xl">
                Your Campus.
                <span className="block">Your Tribe.</span>
                <span className="block bg-gradient-to-r from-[#c084fc] via-[#a855f7] to-[#f472b6] bg-clip-text text-transparent drop-shadow-[0_0_30px_rgba(168,85,247,0.35)]">
                  Your Voice.
                </span>
              </h1>

              <p className="mt-6 max-w-xl text-lg leading-relaxed text-[#b7a9c9] sm:text-xl">
                Mijedu is the education-focused social platform for Malawian students — a safe
                space to share stories, build your campus tribe, and shop the Bwalo Market.
                Join in seconds; no ID upload required to get started.
              </p>

              <div className="mt-10 flex flex-col gap-4 sm:flex-row sm:items-center">
                <button
                  onClick={goAuth}
                  className="group inline-flex h-[52px] items-center gap-3 rounded-full bg-gradient-to-r from-[#7c3aed] via-[#8b5cf6] to-[#a855f7] pl-7 pr-2.5 text-base font-semibold text-white shadow-[0_0_45px_rgba(168,85,247,0.5)] transition-all duration-500 ease-premium hover:shadow-[0_0_70px_rgba(168,85,247,0.7)] active:scale-[0.98]"
                >
                  Get Started
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/20 transition-transform duration-500 group-hover:translate-x-1 group-hover:scale-105">
                    <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
                  </span>
                </button>
                <button
                  onClick={scrollToSections}
                  className="group inline-flex h-[52px] items-center gap-3 rounded-full border border-white/10 bg-white/5 pl-6 pr-2.5 text-base font-medium text-white backdrop-blur-md transition-all duration-500 ease-premium hover:bg-white/10 active:scale-[0.98]"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 transition-transform duration-500 group-hover:scale-105">
                    <Play className="h-3.5 w-3.5 fill-current" strokeWidth={1.5} />
                  </span>
                  Watch Overview
                </button>
              </div>

              <div className="mt-8 flex items-center gap-2.5 text-sm text-[#b7a9c9]">
                <ShieldCheck className="h-4 w-4 text-[#c084fc]" strokeWidth={1.5} />
                Accepted into the app straight away — verification is optional, not the door in.
              </div>
            </motion.div>

            {/* Right column — portrait hero visual in a glass frame */}
            <motion.div
              initial={{ opacity: 0, y: 44, filter: 'blur(12px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              transition={{ duration: 1, delay: 0.18, ease: EASE }}
              className="relative mx-auto w-full max-w-[300px] sm:max-w-[330px] lg:max-w-[360px]"
            >
              {/* Animated glow behind the frame */}
              <div className="absolute -inset-10 -z-10 rounded-[4rem] bg-gradient-to-tr from-[#8b5cf6]/40 via-[#ec4899]/25 to-transparent blur-3xl" />

              {/* Outer glass shell */}
              <div className="relative rounded-[3rem] p-2.5 ring-1 ring-white/10 bg-white/[0.05] shadow-[0_40px_100px_rgba(0,0,0,0.55)] backdrop-blur-xl">
                {/* Inner core */}
                <div className="relative overflow-hidden rounded-[2.5rem]">
                  <img
                    src={heroImage}
                    alt="Mijedu on your phone — tribes, feed, market and AI tutor"
                    className="aspect-[9/16] w-full object-cover object-top"
                    loading="eager"
                  />
                  {/* Soft vignette so the bright screen settles into the dark page */}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0d0616]/35 via-transparent to-transparent" />
                  {/* Top hairline sheen */}
                  <div className="absolute inset-x-6 top-4 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent" />
                </div>

                {/* Floating glass card — market */}
                <motion.div
                  animate={{ y: [0, -10, 0] }}
                  transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
                  className="absolute -right-8 top-16 flex items-center gap-2 rounded-full border border-white/10 bg-[#160928]/80 py-2.5 pl-3 pr-4 shadow-2xl shadow-black/50 backdrop-blur-2xl sm:-right-12"
                >
                  <Store className="h-4 w-4 text-[#f472b6]" strokeWidth={1.5} />
                  <span className="text-xs font-medium text-white">Bwalo Market</span>
                </motion.div>

                {/* Floating glass chip — tribe members */}
                <motion.div
                  animate={{ y: [0, 8, 0] }}
                  transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut', delay: 0.8 }}
                  className="absolute -left-8 bottom-24 flex items-center gap-2 rounded-full border border-white/10 bg-[#160928]/80 py-2.5 pl-3 pr-4 shadow-2xl shadow-black/50 backdrop-blur-2xl sm:-left-12"
                >
                  <Users className="h-4 w-4 text-[#c084fc]" strokeWidth={1.5} />
                  <span className="text-xs font-medium text-white">2.4k in your tribe</span>
                </motion.div>
              </div>
            </motion.div>
          </section>

          {/* ── Brand strip ──────────────────────────────────────────── */}
          <motion.div {...fadeUp} className="mx-auto max-w-6xl px-6 pb-20">
            <div className="flex items-center gap-6">
              <div className="h-px flex-1 bg-gradient-to-r from-transparent via-white/15 to-white/15" />
              <p className="text-center text-xs font-semibold uppercase tracking-[0.35em] text-[#8b7fa3]">
                One Campus<span className="mx-3 text-[#a855f7]">·</span>One Tribe<span className="mx-3 text-[#a855f7]">·</span>Endless Possibilities
              </p>
              <div className="h-px flex-1 bg-gradient-to-l from-transparent via-white/15 to-white/15" />
            </div>
          </motion.div>

          {/* ── Section cards (5 uniform, clickable) ─────────────────── */}
          <section id="sections" className="mx-auto max-w-7xl scroll-mt-28 px-6 pb-20">
            <motion.div {...fadeUp} className="mx-auto max-w-2xl text-center">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-1.5 text-[10px] font-medium uppercase tracking-[0.25em] text-[#b7a9c9] backdrop-blur-md">
                The Bwalo Experience
              </span>
              <h2 className="mt-6 text-4xl font-bold tracking-tight sm:text-5xl">
                Everything your campus life needs,{' '}
                <span className="bg-gradient-to-r from-[#c084fc] to-[#f472b6] bg-clip-text text-transparent">
                  in one Bwalo
                </span>
              </h2>
              <p className="mt-5 text-lg leading-relaxed text-[#b7a9c9]">
                Five ways to live your student life — tap any card to explore.
              </p>
            </motion.div>

            <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-6">
              {marketingSections.map((section, i) => (
                <div
                  key={section.slug}
                  className={i === 3 ? 'lg:col-span-2 lg:col-start-2' : 'lg:col-span-2'}
                >
                  <SectionCard section={section} index={i} />
                </div>
              ))}
            </div>
          </section>

          {/* ── Stats bar (4 equal blocks) ───────────────────────────── */}
          <motion.section {...fadeUp} className="mx-auto max-w-6xl px-6 pb-28">
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[2rem] ring-1 ring-white/10 bg-white/[0.04] backdrop-blur-xl md:grid-cols-4">
              {statBlocks.map((block) => (
                <div
                  key={block.key}
                  className="flex flex-col items-center gap-2 bg-[#120821]/60 px-6 py-8 text-center"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#7c3aed]/20 ring-1 ring-[#a855f7]/30">
                    <block.icon className="h-5 w-5 text-[#c084fc]" strokeWidth={1.75} />
                  </span>
                  <p className="bg-gradient-to-r from-[#c084fc] to-[#f472b6] bg-clip-text text-3xl font-extrabold text-transparent">
                    {statValue(block.key)}
                  </p>
                  <p className="text-xs uppercase tracking-widest text-[#8b7fa3]">{block.label}</p>
                </div>
              ))}
            </div>
          </motion.section>
        </main>

        <LandingFooter />
      </div>
    </div>
  );
};

export default Welcome;
