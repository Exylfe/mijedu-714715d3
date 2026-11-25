import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import { Users, BookOpen, Store, Megaphone, Lock, Globe, Sparkles, ArrowRight, Mail, Instagram, Facebook } from 'lucide-react';
import { Button } from '@/components/ui/button';
import AdaptiveLogo from '@/components/AdaptiveLogo';
import heroImage from '@/assets/demo/welcome-hero.png';
import tribesImg from '@/assets/demo/section-tribes.png';
import tutorImg from '@/assets/demo/section-ai-tutor.png';
import marketImg from '@/assets/demo/section-market.png';

const NAV = [
  { href: '#home', label: 'Home' },
  { href: '#features', label: 'Features' },
  { href: '#about', label: 'About' },
  { href: '#brands', label: 'For Brands' },
];

const Section = ({ id, eyebrow, title, text, points, img, icon: Icon, flip }: {
  id?: string; eyebrow: string; title: string; text: string; points: { icon: typeof Users; t: string }[];
  img: string; icon: typeof Users; flip?: boolean;
}) => (
  <section id={id} className="py-16 md:py-24">
    <div className={`mx-auto max-w-6xl px-5 grid md:grid-cols-2 gap-10 items-center ${flip ? 'md:[&>*:first-child]:order-2' : ''}`}>
      <div>
        <span className="inline-flex items-center gap-2 text-sm font-medium text-primary"><Icon className="w-4 h-4" />{eyebrow}</span>
        <h2 className="mt-3 text-3xl md:text-4xl font-semibold tracking-tight text-foreground">{title}</h2>
        <p className="mt-4 text-muted-foreground leading-relaxed">{text}</p>
        <ul className="mt-6 space-y-3">
          {points.map(({ icon: P, t }) => (
            <li key={t} className="flex items-start gap-3 text-sm text-foreground">
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-accent text-primary"><P className="w-4 h-4" /></span>{t}
            </li>
          ))}
        </ul>
      </div>
      <div className="rounded-2xl border border-border bg-muted p-3">
        <img src={img} alt="" loading="lazy" decoding="async" className="w-full rounded-xl object-cover aspect-[4/3]" />
      </div>
    </div>
  </section>
);

const Welcome = () => (
  <div className="min-h-screen bg-background text-foreground">
    <Helmet>
      <title>MIJEDU — The student super app for Malawi</title>
      <meta name="description" content="MIJEDU connects Malawian university and college students with campus tribes, learning resources, Bwalo and brands." />
    </Helmet>

    <header className="sticky top-0 z-40 border-b border-border bg-background" style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}>
      <div className="mx-auto max-w-6xl px-5 h-16 flex items-center justify-between gap-4">
        <a href="#home" className="flex items-center gap-2"><AdaptiveLogo size="w-8 h-8" /><span className="font-bold tracking-tight">MIJEDU</span></a>
        <nav className="hidden md:flex items-center gap-7 text-sm text-muted-foreground">
          {NAV.map((n) => <a key={n.href} href={n.href} className="hover:text-foreground transition-colors">{n.label}</a>)}
        </nav>
        <div className="flex items-center gap-2">
          <Button asChild variant="ghost" size="sm" className="min-h-[44px]"><Link to="/portal?mode=signin">Sign In</Link></Button>
          <Button asChild size="sm" className="min-h-[44px] hidden sm:inline-flex"><Link to="/portal?mode=signup">Create Account</Link></Button>
        </div>
      </div>
    </header>

    <main>
      <section id="home" className="bg-muted border-b border-border">
        <div className="mx-auto max-w-6xl px-5 py-16 md:py-24 grid md:grid-cols-2 gap-12 items-center">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-3 py-1 text-xs font-medium text-primary">
              <Sparkles className="w-3.5 h-3.5" /> Built for Malawian students
            </span>
            <h1 className="mt-5 text-4xl md:text-5xl font-semibold tracking-tight leading-[1.1]">Your campus, all in one app.</h1>
            <p className="mt-5 text-lg text-muted-foreground leading-relaxed max-w-lg">
              Join your university tribe, study smarter with the AI Tutor, buy and sell on Bwalo, and discover opportunities from brands that care about students.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row gap-3">
              <Button asChild size="lg" className="min-h-[48px]"><Link to="/portal?mode=signup">Create Account <ArrowRight className="w-4 h-4" /></Link></Button>
              <Button asChild size="lg" variant="outline" className="min-h-[48px]"><Link to="/portal?mode=signin">Sign In</Link></Button>
            </div>
          </div>
          <div className="rounded-3xl border border-border bg-background p-3 shadow-sm">
            <img src={heroImage} alt="MIJEDU app preview" fetchPriority="high" decoding="async" className="w-full rounded-2xl object-cover" />
          </div>
        </div>
      </section>

      <div id="features">
        <Section eyebrow="Tribes" icon={Users} title="Your campus community, private and public."
          text="Every university and college has its own tribe — the place for official announcements, notes and student conversations."
          points={[{ icon: Lock, t: 'Private tribe feed for verified members of your campus' }, { icon: Globe, t: 'Public feed to connect with students across Malawi' }, { icon: Megaphone, t: 'Pinned announcements from your tribe admins' }]}
          img={tribesImg} />
        <div className="bg-muted border-y border-border">
          <Section flip eyebrow="Learning" icon={BookOpen} title="Study smarter with your course material."
            text="Upload your course documents and ask the AI Tutor questions about them. Shared course libraries keep your class's notes in one place."
            points={[{ icon: Sparkles, t: 'AI Tutor answers grounded in your own documents' }, { icon: BookOpen, t: 'Course libraries organised by programme and year' }]}
            img={tutorImg} />
        </div>
        <Section eyebrow="Bwalo" icon={Store} title="The student marketplace and hangout."
          text="Buy and sell safely with verified students on your campus, and join live chat rooms and short videos from your community."
          points={[{ icon: Store, t: 'Listings only from verified students' }, { icon: Users, t: 'Chat rooms and reels from your campus' }]}
          img={marketImg} />
      </div>

      <section id="brands" className="py-16 md:py-24 bg-muted border-y border-border">
        <div className="mx-auto max-w-4xl px-5 text-center">
          <span className="inline-flex items-center gap-2 text-sm font-medium text-primary"><Megaphone className="w-4 h-4" />Opportunities & brands</span>
          <h2 className="mt-3 text-3xl md:text-4xl font-semibold tracking-tight">Reach Malawi's students where they already are.</h2>
          <p className="mt-4 text-muted-foreground leading-relaxed">
            Brands and media hubs share offers, products, internships and events directly with campus communities. Every partner is reviewed before going live.
          </p>
          <Button asChild size="lg" className="mt-8 min-h-[48px]"><Link to="/portal?mode=signup">Partner with MIJEDU</Link></Button>
        </div>
      </section>

      <section id="about" className="py-16 md:py-24">
        <div className="mx-auto max-w-4xl px-5">
          <div className="rounded-3xl bg-primary px-6 py-12 md:px-12 text-center text-primary-foreground">
            <h2 className="text-3xl md:text-4xl font-semibold tracking-tight">Join your campus on MIJEDU.</h2>
            <p className="mt-4 opacity-90 max-w-xl mx-auto">MIJEDU is a student-focused super app connecting Malawian students with their communities, learning and opportunities. Free for students.</p>
            <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
              <Button asChild size="lg" variant="secondary" className="min-h-[48px] bg-background text-primary hover:bg-accent"><Link to="/portal?mode=signup">Create your account</Link></Button>
            </div>
          </div>
        </div>
      </section>
    </main>

    <footer className="border-t border-border bg-muted">
      <div className="mx-auto max-w-6xl px-5 py-12 grid gap-8 sm:grid-cols-2 md:grid-cols-4 text-sm">
        <div>
          <div className="flex items-center gap-2"><AdaptiveLogo size="w-7 h-7" /><span className="font-bold">MIJEDU</span></div>
          <p className="mt-3 text-muted-foreground">The student super app for Malawi.</p>
        </div>
        <div>
          <h3 className="font-semibold mb-3">Explore</h3>
          <ul className="space-y-2 text-muted-foreground">
            <li><Link to="/campus-tribes" className="hover:text-foreground">Tribes</Link></li>
            <li><Link to="/ai-tutor" className="hover:text-foreground">AI Tutor</Link></li>
            <li><Link to="/bwalo-market" className="hover:text-foreground">Bwalo Market</Link></li>
          </ul>
        </div>
        <div>
          <h3 className="font-semibold mb-3">Contact</h3>
          <ul className="space-y-2 text-muted-foreground">
            <li><a href="mailto:hello@mijedu.com" className="inline-flex items-center gap-2 hover:text-foreground"><Mail className="w-4 h-4" />hello@mijedu.com</a></li>
            <li className="flex gap-3 pt-1">
              <a href="https://instagram.com/mijedu" target="_blank" rel="noopener noreferrer" aria-label="Instagram" className="hover:text-foreground"><Instagram className="w-5 h-5" /></a>
              <a href="https://facebook.com/mijedu" target="_blank" rel="noopener noreferrer" aria-label="Facebook" className="hover:text-foreground"><Facebook className="w-5 h-5" /></a>
            </li>
          </ul>
        </div>
        <div>
          <h3 className="font-semibold mb-3">Legal</h3>
          <ul className="space-y-2 text-muted-foreground">
            <li><Link to="/portal?mode=signup" className="hover:text-foreground">Terms of Use</Link></li>
            <li><Link to="/portal?mode=signup" className="hover:text-foreground">Privacy Policy</Link></li>
          </ul>
        </div>
      </div>
      <p className="border-t border-border py-5 text-center text-xs text-muted-foreground">© {new Date().getFullYear()} MIJEDU. All rights reserved.</p>
    </footer>
  </div>
);

export default Welcome;
