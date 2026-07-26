"use client";

/**
 * LazyMotion loads the ~5kb `domAnimation` feature bundle instead of the full
 * ~34kb motion runtime. Because features are provided this way, every animated
 * element under this provider MUST use `m` from "motion/react" — never
 * `motion`. Using `motion` bypasses LazyMotion and pulls in the full bundle.
 */

import { LazyMotion, domAnimation } from "motion/react";
import type { ReactNode } from "react";

export function MotionProvider({ children }: { children: ReactNode }) {
  return <LazyMotion features={domAnimation}>{children}</LazyMotion>;
}
