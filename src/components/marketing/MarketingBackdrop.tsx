import { motion } from 'framer-motion';

// Slow-drifting ambient particles behind the hero (transform/opacity only).
const particles = [
  { left: '8%', top: '22%', size: 3, duration: 9, delay: 0 },
  { left: '16%', top: '68%', size: 2, duration: 11, delay: 1.2 },
  { left: '26%', top: '38%', size: 2, duration: 8, delay: 2.4 },
  { left: '38%', top: '14%', size: 3, duration: 12, delay: 0.8 },
  { left: '48%', top: '78%', size: 2, duration: 9.5, delay: 3 },
  { left: '58%', top: '30%', size: 2, duration: 10, delay: 1.6 },
  { left: '68%', top: '62%', size: 3, duration: 8.5, delay: 2 },
  { left: '78%', top: '18%', size: 2, duration: 11.5, delay: 0.4 },
  { left: '86%', top: '50%', size: 2, duration: 9, delay: 3.2 },
  { left: '92%', top: '80%', size: 3, duration: 10.5, delay: 1 },
];

/**
 * Fixed cinematic background shared by every landing page: deep purple
 * gradient, ambient glow orbs, dot grid, drifting particles + film grain.
 */
const MarketingBackdrop = () => (
  <>
    {/* Fixed background layer */}
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      {/* Base: deep purple gradient + top-right purple radial */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(139,92,246,0.28),transparent_38%),linear-gradient(135deg,#0d0616,#150b24)]" />
      {/* Ambient glow orbs */}
      <motion.div
        className="absolute -top-44 -left-40 h-[38rem] w-[38rem] rounded-full bg-[#8b5cf6]/25 blur-3xl"
        animate={{ y: [0, 40, 0], x: [0, 24, 0] }}
        transition={{ duration: 24, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div
        className="absolute top-1/3 -right-48 h-[36rem] w-[36rem] rounded-full bg-[#a855f7]/20 blur-3xl"
        animate={{ y: [0, -36, 0], x: [0, -20, 0] }}
        transition={{ duration: 28, repeat: Infinity, ease: 'easeInOut', delay: 2 }}
      />
      <motion.div
        className="absolute -bottom-56 left-1/4 h-[34rem] w-[34rem] rounded-full bg-[#ec4899]/15 blur-3xl"
        animate={{ y: [0, -32, 0], x: [0, 30, 0] }}
        transition={{ duration: 26, repeat: Infinity, ease: 'easeInOut', delay: 4 }}
      />
      {/* Dot grid, faded toward the bottom */}
      <div className="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.07)_1px,transparent_1px)] [background-size:26px_26px] [mask-image:linear-gradient(to_bottom,black,transparent_70%)]" />
      {/* Drifting particles */}
      {particles.map((p, i) => (
        <motion.span
          key={i}
          className="absolute rounded-full bg-[#c084fc]/60"
          style={{ left: p.left, top: p.top, width: p.size, height: p.size }}
          animate={{ y: [0, -60, 0], opacity: [0, 0.9, 0] }}
          transition={{ duration: p.duration, repeat: Infinity, ease: 'easeInOut', delay: p.delay }}
        />
      ))}
    </div>

    {/* Fixed film-grain overlay (never scrolls) */}
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 z-[60] opacity-[0.035] mix-blend-overlay"
      style={{
        backgroundImage:
          "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.5'/%3E%3C/svg%3E\")",
      }}
    />
  </>
);

export default MarketingBackdrop;
