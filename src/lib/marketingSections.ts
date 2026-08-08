import {
  Users,
  Newspaper,
  Store,
  GraduationCap,
  Compass,
  Lock,
  Bell,
  Send,
  Sparkles,
  MessagesSquare,
  BadgeCheck,
  Tag,
  Heart,
  Zap,
  BookOpen,
  Clock,
  CalendarDays,
  UserPlus,
  Globe,
  type LucideIcon,
} from 'lucide-react';
import tribesImg from '@/assets/demo/section-tribes.png';
import globalFeedImg from '@/assets/demo/section-global-feed.png';
import marketImg from '@/assets/demo/section-market.png';
import aiTutorImg from '@/assets/demo/section-ai-tutor.png';
import exploreImg from '@/assets/demo/section-explore.png';

export interface MarketingBullet {
  icon: LucideIcon;
  title: string;
  desc: string;
}

export interface MarketingSection {
  /** Route slug — also used as the nav "active" key. */
  slug: string;
  /** Zero-padded number shown in the eyebrow (e.g. "01"). */
  number: string;
  /** Label used in nav + eyebrow. */
  label: string;
  /** Route path for the detail page. */
  path: string;
  /** Icon badge used on the home page card + detail page eyebrow. */
  icon: LucideIcon;
  /** Home-page card icon accent gradient. */
  gradient: string;
  /** Two-line headline — line two renders in accent purple. */
  headline: [string, string];
  /** One-short-paragraph description (detail page). */
  description: string;
  /** 2–3 line description used on the home page card. */
  cardDesc: string;
  bullets: MarketingBullet[];
  /** Primary CTA label on the detail page. */
  ctaLabel: string;
  /** Where the CTA connects — the real app feature route. */
  ctaHref: string;
  image: string;
  /** Alt text for the detail page hero image. */
  imageAlt: string;
}

/**
 * The five Bwalo pillars. One data array drives the home page card grid
 * AND the shared section detail template — the two never drift apart.
 */
export const marketingSections: MarketingSection[] = [
  {
    slug: 'campus-tribes',
    number: '01',
    label: 'Campus Tribes',
    path: '/campus-tribes',
    icon: Users,
    gradient: 'from-[#7c3aed] to-[#a855f7]',
    headline: ['Your tribe.', 'Your space.'],
    description:
      'A private, closed community for your university tribe — classmates only. Share news, notices and banter in a space that truly belongs to you.',
    cardDesc: 'Your university’s private, closed community — classmates only.',
    bullets: [
      { icon: Lock, title: 'Private & Secure', desc: 'Invite-only, verified classmates in a closed space.' },
      { icon: Bell, title: 'Stay Updated', desc: 'Announcements and notices that never get buried.' },
      { icon: Users, title: 'Real Connections', desc: 'The people you actually see in lectures, together.' },
    ],
    ctaLabel: 'Join Your Tribe',
    ctaHref: '/tribe-feed',
    image: tribesImg,
    imageAlt: 'Campus Tribes — your private university community',
  },
  {
    slug: 'global-feed',
    number: '02',
    label: 'Global Bwalo Feed',
    path: '/global-feed',
    icon: Newspaper,
    gradient: 'from-[#9333ea] to-[#ec4899]',
    headline: ['One feed.', 'Everyone.'],
    description:
      'The public feed for the whole student community. Post updates, stories and ideas — and watch the conversation travel across every campus.',
    cardDesc: 'The public feed for the whole student community.',
    bullets: [
      { icon: Send, title: 'Share Freely', desc: 'Post updates, stories and ideas in seconds.' },
      { icon: Sparkles, title: 'Discover More', desc: 'Surface trending moments from every campus.' },
      { icon: MessagesSquare, title: 'Join the Conversation', desc: 'React, comment and open live rooms from posts.' },
    ],
    ctaLabel: 'Explore the Feed',
    ctaHref: '/feed',
    image: globalFeedImg,
    imageAlt: 'Global Bwalo Feed — the whole student community in one place',
  },
  {
    slug: 'bwalo-market',
    number: '03',
    label: 'Bwalo Market',
    path: '/bwalo-market',
    icon: Store,
    gradient: 'from-[#ec4899] to-[#a855f7]',
    headline: ['Shop. Support.', 'Student-powered.'],
    description:
      'A student-led marketplace of verified, student-run stalls and partner brands. Shop exclusive deals, support local hustles, and keep it on campus.',
    cardDesc: 'Student-led marketplace with verified student-run stalls.',
    bullets: [
      { icon: BadgeCheck, title: 'Verified Stalls', desc: 'Every seller is a checked, real student.' },
      { icon: Tag, title: 'Exclusive Deals', desc: 'Campus-only offers you won’t find anywhere else.' },
      { icon: Heart, title: 'Support Locally', desc: 'Your money stays in the student economy.' },
    ],
    ctaLabel: 'Start Shopping',
    ctaHref: '/market',
    image: marketImg,
    imageAlt: 'Bwalo Market — student-powered marketplace',
  },
  {
    slug: 'ai-tutor',
    number: '04',
    label: 'AI Tutor',
    path: '/ai-tutor',
    icon: GraduationCap,
    gradient: 'from-[#8b5cf6] to-[#7c3aed]',
    headline: ['Learn smarter.', 'Anytime.'],
    description:
      'An AI-powered tutor that helps with coursework, questions and study support — grounded in your own course materials, not guesswork.',
    cardDesc: 'AI-powered study help, grounded in your own course notes.',
    bullets: [
      { icon: Zap, title: 'Instant Help', desc: 'Get answers to coursework questions on the spot.' },
      { icon: BookOpen, title: 'Personalized Learning', desc: 'Grounded in the notes and materials you upload.' },
      { icon: Clock, title: 'Available 24/7', desc: 'A study companion that never sleeps or queues.' },
    ],
    ctaLabel: 'Try AI Tutor',
    ctaHref: '/ai-assistant',
    image: aiTutorImg,
    imageAlt: 'AI Tutor — learn smarter, anytime',
  },
  {
    slug: 'explore-connect',
    number: '05',
    label: 'Explore & Connect',
    path: '/explore-connect',
    icon: Compass,
    gradient: 'from-[#a855f7] to-[#ec4899]',
    headline: ['Meet new people.', 'Explore campuses.'],
    description:
      'Discover events, students and communities across campuses. Follow what matters, surface what’s trending, and connect beyond your own tribe.',
    cardDesc: 'Discover events, students and communities across campuses.',
    bullets: [
      { icon: CalendarDays, title: 'Discover Events', desc: 'Find campus happenings before they pass you by.' },
      { icon: UserPlus, title: 'Meet Students', desc: 'Follow classmates, tribes and brands that matter.' },
      { icon: Globe, title: 'Connect Beyond Your Campus', desc: 'Reach the whole student network, not just your tribe.' },
    ],
    ctaLabel: 'Start Exploring',
    ctaHref: '/explore',
    image: exploreImg,
    imageAlt: 'Explore & Connect — meet people across campuses',
  },
];

/** Lookup helper for the shared detail template + nav active state. */
export const getSection = (slug: string): MarketingSection | undefined =>
  marketingSections.find((s) => s.slug === slug);
