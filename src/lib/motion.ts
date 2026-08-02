import type { Variants } from 'framer-motion';

/**
 * Shared motion choreography tokens for the app.
 *
 * The ease curve matches the design system (cubic-bezier(0.32,0.72,0,1)) used
 * across buttons and section reveals — keep every entrance animation on this
 * curve so the app feels like one product, not a set of ad-hoc tweens.
 *
 * Reduced-motion preferences are already honored globally via
 * <MotionConfig reducedMotion="user"> in main.tsx, so these variants do not
 * need their own media-query handling.
 */
export const EASE: [number, number, number, number] = [0.32, 0.72, 0, 1];

export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE } },
};

export const fadeIn: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.5, ease: EASE } },
};

export const fadeRight: Variants = {
  hidden: { opacity: 0, x: 24 },
  visible: { opacity: 1, x: 0, transition: { duration: 0.5, ease: EASE } },
};

export const scaleIn: Variants = {
  hidden: { opacity: 0, scale: 0.9 },
  visible: { opacity: 1, scale: 1, transition: { duration: 0.4, ease: EASE } },
};

/**
 * Parent container that staggers its children's `visible` animation.
 * Pair with the fadeUp/fadeIn/etc. child variants:
 *
 *   <motion.div variants={staggerContainer} initial="hidden" whileInView="visible" viewport={{ once: true, margin: '-40px' }}>
 *     <motion.div variants={fadeUp}>...</motion.div>
 *     ...
 *   </motion.div>
 */
export const staggerContainer: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.06, delayChildren: 0.05 } },
};

/** Shared viewport config so all reveals trigger at the same scroll depth. */
export const VIEWPORT_ONCE = { once: true, margin: '-40px' as const };
