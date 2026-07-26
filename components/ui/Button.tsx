"use client";

import { m, type HTMLMotionProps } from "motion/react";
import type { ReactNode } from "react";

import { useMotionSafe } from "@/components/motion/variants";
import { cn } from "@/lib/utils";

const variantStyles = {
  primary: "bg-accent text-canvas hover:brightness-110",
  ghost:
    "bg-transparent text-ink border border-transparent hover:border-line",
  subtle: "bg-raised text-ink hover:bg-overlay",
} as const;

const sizeStyles = {
  sm: "h-8 px-3 text-sm",
  md: "h-10 px-4 text-sm",
  lg: "h-11 px-5 text-base",
} as const;

type ButtonProps = Omit<HTMLMotionProps<"button">, "children"> & {
  variant?: keyof typeof variantStyles;
  size?: keyof typeof sizeStyles;
  loading?: boolean;
  children?: ReactNode;
};

export function Button({
  className,
  variant = "primary",
  size = "md",
  loading = false,
  disabled,
  type = "button",
  children,
  ...props
}: ButtonProps) {
  const motionSafe = useMotionSafe();
  const isDisabled = Boolean(disabled || loading);

  return (
    <m.button
      {...props}
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      whileTap={motionSafe && !isDisabled ? { scale: 0.97 } : undefined}
      transition={{ duration: 0.12 }}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas",
        "disabled:pointer-events-none disabled:opacity-40",
        variantStyles[variant],
        sizeStyles[size],
        className,
      )}
    >
      {loading ? (
        <span
          className="size-3.5 shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent"
          aria-hidden
        />
      ) : null}
      {children}
    </m.button>
  );
}
