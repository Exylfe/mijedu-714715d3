import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Users,
  Newspaper,
  Store,
  Compass,
  Sparkles,
  ShieldCheck,
  ChevronDown,
  GraduationCap,
  MessagesSquare,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useNavigate, useLocation } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import AdaptiveLogo from '@/components/AdaptiveLogo';
import { supabase } from '@/integrations/supabase/client';

// Marketing contact — pre-login support route is gated, so point at email.
const CONTACT_EMAIL = 'help@mijedu.app';

const fadeUp = {
  initial: { opacity: 0, y: 26 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, amount: 0.25 },
  transition: { duration: 0.6, ease: 'easeOut' as const },
};

interface HomeStats {
  tribes: number;
  students: number;
}

const features = [
  {
    icon: Users,
    title: 'Campus Tribes',
    body: 'Join your university’s private tribe — a closed Bwalo where classmates share news, notices and banter away from the public feed.',
    gradient: 'from-neon-purple to-neon-violet',
  },
  {
    icon: Newspaper,
    title: 'Global Bwalo Feed',
    body: 'The public feed for the whole student community. Post updates, stories and ideas and watch the conversation travel across campuses.',
    gradient: 'from-neon-pink to-neon-purple',
  },
  {
    icon: Store,
    title: 'Bwalo Market',
    body: 'A student-led marketplace. Shop verified student-run stalls, partner brands and exclusive deals — all inside the app.',
    gradient: 'from-neon-violet to-neon-pink',
  },
  {
    icon: GraduationCap,
    title: 'Your AI Tutor',
    body: 'A study companion that never sleeps. Ask it to unpack a lecture, break down a past paper, or turn your uploaded course notes into plain-language answers — grounded in your own material, not guesswork.',
    gradient: 'from-neon-purple to-neon-pink',
  },
  {
    icon: MessagesSquare,
    title: 'Posts That Become Conversations',
    body: 'Every post can open into a live room. Tap through from the feed and you are talking — a study group, a deal, a debate — instead of shouting into a timeline.',
    gradient: 'from-neon-pink to-neon-violet',
  },
  {
    icon: Compass,
    title: 'Explore & Connect',
    body: 'Discover tribes, follow classmates and brands, and surface the moments trending across every campus on the network.',
    gradient: 'from-neon-purple to-neon-pink',
  },
];


const steps = [
  {
    step: '01',
    title: 'Create your account',
    body: 'Sign up with your email or Google in under a minute — no ID upload to get started.',
  },
  {
    step: '02',
    title: 'Pick your tribe',
    body: 'Choose the university or media hub you belong to and land straight in your campus Bwalo.',
  },
  {
    step: '03',
    title: 'Start sharing',
    body: 'Post, react, follow and shop — you’re in from day one.',
  },
];

// Compact terms summary (mirrors the in-app Community Terms).
const guidelines = [
  'Real identity & respect — Mijedu is built for verified Malawian students.',
  'No harassment, hate speech, exam-cheating, scams, plagiarism or illegal content.',
  'Bwalo Market sellers must list real products and honour stated prices.',
  'Your data is handled in line with the Malawi Data Protection Act.',
  'Sharing credentials, impersonation or abusing verification leads to suspension.',
];

const Welcome = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [stats, setStats] = useState<HomeStats>({ tribes: 0, students: 0 });
  const [showTerms, setShowTerms] = useState(false);
  // Open the terms block in the footer if the page loads with #terms.
  useEffect(() => {
    if (location.hash === '#terms') setShowTerms(true);
  }, [location.hash]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [tribesRes, studentsRes] = await Promise.all([
          supabase
            .from('tribes')
            .select('id', { count: 'exact', head: true })
            .eq('is_visible', true),
          supabase
            .from('profiles')
            .select('id', { count: 'exact', head: true }),
        ]);
        if (!active) return;
        setStats({
          tribes: tribesRes.count ?? 0,
          students: studentsRes.count ?? 0,
        });
      } catch {
        // Keep the static 0s; the stats band hides itself when empty.
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const formatNumber = (n: number) =>
    n >= 1000 ? `${(n / 1000).toFixed(n % 1000 ? 1 : 0)}k` : String(n);

  const hasStats = stats.tribes > 0 || stats.students > 0;
  const scrollToTerms = () => setShowTerms((v) => !v);

  return (
    <div className="min-h-screen bg-[#0b0613] text-neutral-100 antialiased overflow-x-hidden">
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

      {/* Ambient gradient orbs */}
      <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div className="absolute -top-40 -left-32 w-[36rem] h-[36rem] rounded-full bg-[#a855f7]/25 blur-3xl" />
        <div className="absolute top-1/3 -right-40 w-[34rem] h-[34rem] rounded-full bg-[#ec4899]/20 blur-3xl" />
        <div className="absolute -bottom-48 left-1/3 w-[32rem] h-[32rem] rounded-full bg-[#8b5cf6]/20 blur-3xl" />
        <div className="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.06)_1px,transparent_1px)] [background-size:28px_28px] opacity-40" />
      </div>

      <div className="relative z-10">
        {/* Header / nav */}
        <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
          <a href="/" className="flex items-center gap-2.5" aria-label="Mijedu home">
            <AdaptiveLogo size="w-10 h-10" />
            <span className="text-xl font-bold tracking-tight bg-gradient-to-r from-[#c084fc] to-[#f472b6] bg-clip-text text-transparent">
              mijedu
            </span>
          </a>
          <nav className="flex items-center gap-2 sm:gap-3">
            <Button
              variant="ghost"
              className="text-neutral-300 hover:text-white hover:bg-white/10"
              onClick={() => navigate('/auth')}
            >
              Sign In
            </Button>
            <Button
              onClick={() => navigate('/auth')}
              className="h-10 rounded-full bg-gradient-to-r from-[#a855f7] to-[#ec4899] text-white font-semibold hover:opacity-90 transition-opacity shadow-lg shadow-[#a855f7]/30"
            >
              Get Started
              <ArrowRight className="ml-1.5 w-4 h-4" />
            </Button>
          </nav>
        </header>

        {/* Hero */}
        <main>
          <section className="mx-auto max-w-6xl px-5 pt-10 pb-20 sm:pt-16 sm:pb-28">
            <div className="grid items-center gap-14 lg:grid-cols-[1.05fr_0.95fr]">
              <motion.div
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, ease: 'easeOut' }}
              >
                <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-xs font-medium text-neutral-300 backdrop-blur">
                  <Sparkles className="w-3.5 h-3.5 text-[#f472b6]" />
                  Malawi’s student super-app
                </span>

                <h1 className="mt-6 text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
                  Your Campus.{' '}
                  <span className="bg-gradient-to-r from-[#c084fc] via-[#e879f9] to-[#f472b6] bg-clip-text text-transparent">
                    Your Tribe.
                  </span>{' '}
                  Your Voice.
                </h1>

                <p className="mt-5 max-w-xl text-lg leading-relaxed text-neutral-300">
                  Mijedu is the education-focused social platform for Malawian students — a safe
                  space to share stories, build your campus tribe, and shop the Bwalo Market.
                  Join in seconds; no ID upload required to get started.
                </p>

                <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
                  <Button
                    size="lg"
                    onClick={() => navigate('/auth')}
                    className="h-13 px-7 rounded-full bg-gradient-to-r from-[#a855f7] to-[#ec4899] text-base font-semibold hover:opacity-90 transition-opacity shadow-xl shadow-[#a855f7]/30"
                  >
                    Create your account
                    <ArrowRight className="ml-2 w-5 h-5" />
                  </Button>
                  <Button
                    size="lg"
                    variant="outline"
                    onClick={() => navigate('/auth')}
                    className="h-13 px-7 rounded-full border-white/15 bg-white/5 text-neutral-100 hover:bg-white/10 hover:text-white"
                  >
                    Sign In
                  </Button>
                </div>

                <div className="mt-6 flex items-center gap-2 text-sm text-neutral-400">
                  <ShieldCheck className="w-4 h-4 text-[#c084fc]" />
                  Accepted into the app straight away — verification is optional, not the door in.
                </div>
              </motion.div>

              {/* Phone mockup */}
              <motion.div
                initial={{ opacity: 0, y: 36 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.8, delay: 0.15, ease: 'easeOut' }}
                className="relative mx-auto w-full max-w-[22rem]"
                aria-hidden
              >
                <div className="relative rounded-[2.5rem] border border-white/10 bg-white/[0.03] p-3 shadow-2xl shadow-[#a855f7]/20 backdrop-blur-xl">
                  <div className="rounded-[2rem] bg-[#120a20] p-4">
                    {/* Story pills */}
                    <div className="flex gap-2.5">
                      {[
                        ['from-[#c084fc] to-[#ec4899]', 'M'],
                        ['from-[#a78bfa] to-[#f472b6]', 'T'],
                        ['from-[#f472b6] to-[#fb7185]', 'K'],
                        ['from-[#8b5cf6] to-[#e879f9]', 'B'],
                      ].map(([g, label]) => (
                        <div
                          key={label}
                          className={`flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br ${g} ring-2 ring-[#120a20] ring-offset-2 ring-offset-[#120a20]`}
                        >
                          <span className="text-sm font-bold text-white">{label}</span>
                        </div>
                      ))}
                    </div>

                    {/* Post card */}
                    <div className="mt-4 rounded-2xl bg-white/[0.04] p-4">
                      <div className="flex items-center gap-2">
                        <div className="h-8 w-8 rounded-full bg-gradient-to-br from-[#a855f7] to-[#ec4899]" />
                        <div>
                          <p className="text-xs font-semibold text-white">Tione</p>
                          <p className="text-[10px] text-neutral-400">University of Malawi #Bwalo</p>
                        </div>
                      </div>
                      <p className="mt-3 text-sm leading-snug text-neutral-200">
                        Software Engineering module 3 done and dusted 🎉 See you all at the guild
                        meeting tonight!
                      </p>
                      <div className="mt-3 flex gap-4 text-[11px] text-neutral-400">
                        <span>🔥 128</span>
                        <span>💬 18</span>
                        <span>↗ 45</span>
                      </div>
                    </div>

                    {/* Floating mini-cards */}
                    <div className="mt-3 flex items-center justify-between gap-2 text-[10px] text-neutral-300">
                      <div className="flex items-center gap-1.5 rounded-full bg-white/5 px-3 py-1.5">
                        <Store className="w-3 h-3 text-[#f472b6]" /> Bwalo Market
                      </div>
                      <div className="flex items-center gap-1.5 rounded-full bg-white/5 px-3 py-1.5">
                        <Users className="w-3 h-3 text-[#c084fc]" /> 2.4k in your tribe
                      </div>
                    </div>
                  </div>
                </div>

                {/* Glow behind mockup */}
                <div className="absolute -inset-6 -z-10 rounded-[3rem] bg-gradient-to-tr from-[#a855f7]/30 via-[#ec4899]/20 to-transparent blur-2xl" />
              </motion.div>
            </div>
          </section>

          {/* Stats band */}
          {hasStats && (
            <motion.section {...fadeUp} className="mx-auto max-w-6xl px-5 pb-20">
              <div className="grid grid-cols-2 gap-6 rounded-3xl border border-white/10 bg-white/[0.03] p-8 text-center backdrop-blur sm:grid-cols-2 md:grid-cols-4">
                <div>
                  <p className="text-3xl font-extrabold bg-gradient-to-r from-[#c084fc] to-[#f472b6] bg-clip-text text-transparent">
                    {formatNumber(stats.tribes)}
                  </p>
                  <p className="mt-1 text-sm text-neutral-400">Campus tribes</p>
                </div>
                <div>
                  <p className="text-3xl font-extrabold bg-gradient-to-r from-[#c084fc] to-[#f472b6] bg-clip-text text-transparent">
                    {formatNumber(stats.students)}
                  </p>
                  <p className="mt-1 text-sm text-neutral-400">Students in the Bwalo</p>
                </div>
                <div>
                  <p className="text-3xl font-extrabold bg-gradient-to-r from-[#c084fc] to-[#f472b6] bg-clip-text text-transparent">
                    ∞
                  </p>
                  <p className="mt-1 text-sm text-neutral-400">Stories shared daily</p>
                </div>
                <div>
                  <p className="text-3xl font-extrabold bg-gradient-to-r from-[#c084fc] to-[#f472b6] bg-clip-text text-transparent">
                    24/7
                  </p>
                  <p className="mt-1 text-sm text-neutral-400">AI study help</p>
                </div>
              </div>
            </motion.section>
          )}

          {/* Positioning */}
          <motion.section {...fadeUp} className="mx-auto max-w-3xl px-5 pb-20 text-center">
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
              A home for student life, on and off campus
            </h2>
            <p className="mt-5 text-lg leading-relaxed text-neutral-300">
              Mijedu weaves your whole campus experience together — the announcements, the
              communities, the side hustles and the late-night study sessions — into one
              beautifully simple feed built for Malawian students.
            </p>
            <div className="mx-auto mt-8 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-sm text-neutral-400">
              <span className="flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-[#c084fc]" /> Safe, student-first</span>
              <span className="flex items-center gap-2"><Sparkles className="w-4 h-4 text-[#f472b6]" /> Free to join</span>
              <span className="flex items-center gap-2"><Users className="w-4 h-4 text-[#a78bfa]" /> Tribe-gated privacy</span>
            </div>
          </motion.section>

          {/* Features */}
          <section className="mx-auto max-w-6xl px-5 pb-20">
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {features.map((f, i) => (
                <motion.div
                  key={f.title}
                  {...fadeUp}
                  transition={{ ...fadeUp.transition, delay: i * 0.08 }}
                  className="group relative overflow-hidden rounded-3xl border border-white/10 bg-white/[0.03] p-6 transition-colors hover:border-white/20 hover:bg-white/[0.05]"
                >
                  <div className={`mb-5 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${f.gradient} shadow-lg shadow-black/30`}>
                    <f.icon className="h-6 w-6 text-white" />
                  </div>
                  <h3 className="text-lg font-semibold text-white">{f.title}</h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-neutral-400">{f.body}</p>
                </motion.div>
              ))}
            </div>
          </section>

          {/* How it works */}
          <section className="mx-auto max-w-5xl px-5 pb-20">
            <motion.h2 {...fadeUp} className="text-center text-3xl font-bold tracking-tight sm:text-4xl">
              Up and running in minutes
            </motion.h2>
            <div className="mt-12 grid gap-8 sm:grid-cols-3">
              {steps.map((s, i) => (
                <motion.div
                  key={s.step}
                  {...fadeUp}
                  transition={{ ...fadeUp.transition, delay: i * 0.1 }}
                  className="relative"
                >
                  <p className="bg-gradient-to-r from-[#c084fc] to-[#f472b6] bg-clip-text text-4xl font-extrabold text-transparent">
                    {s.step}
                  </p>
                  <h3 className="mt-3 text-lg font-semibold text-white">{s.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-neutral-400">{s.body}</p>
                  {i < steps.length - 1 && (
                    <div className="mt-6 hidden h-px w-full bg-gradient-to-r from-transparent via-white/20 to-transparent sm:block" />
                  )}
                </motion.div>
              ))}
            </div>
          </section>

          {/* CTA band */}
          <motion.section {...fadeUp} className="mx-auto max-w-6xl px-5 pb-24">
            <div className="relative overflow-hidden rounded-[2.5rem] p-10 text-center sm:p-16">
              <div className="absolute inset-0 bg-gradient-to-br from-[#7c3aed] via-[#a855f7] to-[#ec4899] opacity-90" />
              <div className="absolute -top-24 left-1/2 h-64 w-[36rem] -translate-x-1/2 rounded-full bg-white/20 blur-3xl" />
              <div className="relative">
                <AdaptiveLogo size="w-14 h-14" className="mx-auto mb-6" />
                <h2 className="mx-auto max-w-2xl text-3xl font-extrabold leading-tight text-white sm:text-4xl">
                  Your tribe is waiting for you
                </h2>
                <p className="mx-auto mt-4 max-w-xl text-base text-white/85">
                  Create your account, pick your tribe, and step into the Bwalo — no ID upload,
                  no waiting.
                </p>
                <Button
                  size="lg"
                  onClick={() => navigate('/auth')}
                  className="mt-8 h-13 px-8 rounded-full bg-white text-[#7c3aed] font-bold hover:bg-white/90 shadow-2xl shadow-black/20"
                >
                  Join Mijedu free
                  <ArrowRight className="ml-2 w-5 h-5" />
                </Button>
              </div>
            </div>
          </motion.section>
        </main>

        {/* Footer */}
        <footer className="border-t border-white/10 bg-[#0a0511]">
          <div className="mx-auto max-w-6xl px-5 py-14">
            <div className="grid gap-10 md:grid-cols-[1.5fr_1fr_1fr]">
              <div>
                <div className="flex items-center gap-2.5">
                  <AdaptiveLogo size="w-8 h-8" />
                  <span className="text-lg font-bold bg-gradient-to-r from-[#c084fc] to-[#f472b6] bg-clip-text text-transparent">
                    mijedu
                  </span>
                </div>
                <p className="mt-4 max-w-sm text-sm leading-relaxed text-neutral-400">
                  An education-focused social platform uniting Malawian students through campus
                  tribes, the Global Bwalo feed, and the Bwalo Market.
                </p>
              </div>

              <div>
                <h4 className="text-sm font-semibold text-white">Product</h4>
                <ul className="mt-4 space-y-3 text-sm text-neutral-400">
                  <li><button onClick={() => navigate('/auth')} className="hover:text-white transition-colors">Sign up</button></li>
                  <li><button onClick={() => navigate('/auth')} className="hover:text-white transition-colors">Log in</button></li>
                  <li><button onClick={() => navigate('/about')} className="hover:text-white transition-colors">About</button></li>
                </ul>
              </div>

              <div>
                <h4 className="text-sm font-semibold text-white">Company</h4>
                <ul className="mt-4 space-y-3 text-sm text-neutral-400">
                  <li><button onClick={scrollToTerms} className="hover:text-white transition-colors">Community Terms</button></li>
                  <li>
                    <a href={`mailto:${CONTACT_EMAIL}`} className="hover:text-white transition-colors">
                      Contact
                    </a>
                  </li>
                  <li><button onClick={() => navigate('/about')} className="hover:text-white transition-colors">Our mission</button></li>
                </ul>
              </div>
            </div>

            {/* Terms accordion */}
            {showTerms && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                className="mt-10 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] p-6"
              >
                <h4 className="flex items-center gap-2 text-sm font-semibold text-white">
                  <ShieldCheck className="w-4 h-4 text-[#c084fc]" />
                  Community Terms highlights
                </h4>
                <ul className="mt-4 space-y-2.5 text-sm text-neutral-400">
                  {guidelines.map((g) => (
                    <li key={g} className="flex gap-2.5">
                      <span className="text-[#f472b6]">•</span>
                      <span>{g}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-4 text-xs text-neutral-500">
                  Full terms are presented in-app at signup. By using Mijedu you agree to them.
                </p>
              </motion.div>
            )}

            <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-white/10 pt-6 text-xs text-neutral-500 sm:flex-row">
              <p>© {new Date().getFullYear()} Mijedu. Made with ♥ in Malawi.</p>
              <button
                onClick={scrollToTerms}
                className="flex items-center gap-1.5 hover:text-neutral-300 transition-colors"
              >
                Community Terms
                <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showTerms ? 'rotate-180' : ''}`} />
              </button>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};

export default Welcome;