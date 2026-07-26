"use client";

import { useReducedMotion, type Transition, type Variants } from "motion/react";

/**
 * Animate ONLY opacity and transform (x, y, scale). Never animate width,
 * height, top, left, margin, or padding — those trigger layout on every frame.
 * (Disclosure is the sole documented exception for height: "auto".)
 */

export const springSoft: Transition = {
  type: "spring",
  stiffness: 260,
  damping: 28,
};

export const springSnappy: Transition = {
  type: "spring",
  stiffness: 420,
  damping: 32,
};

export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: springSoft,
  },
};

export const fadeIn: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { duration: 0.2 },
  },
};

export function staggerContainer(staggerChildren = 0.05): Variants {
  return {
    hidden: {},
    visible: {
      transition: { staggerChildren },
    },
  };
}

export const scaleIn: Variants = {
  hidden: { opacity: 0, scale: 0.97 },
  visible: {
    opacity: 1,
    scale: 1,
    transition: springSoft,
  },
};

/** Pair with AnimatePresence mode="wait" when swapping full screens. */
export const sceneTransition: Variants = {
  initial: { opacity: 0, y: 12 },
  animate: {
    opacity: 1,
    y: 0,
    transition: springSoft,
  },
  exit: {
    opacity: 0,
    y: -8,
    transition: { duration: 0.15 },
  },
};

/** Whether animation should run. Single gate for reduced-motion consumers. */
export function useMotionSafe(): boolean {
  return useReducedMotion() !== true;
}
