import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

const variantStyles = {
  default: "bg-raised text-muted",
  accent: "bg-accent-dim text-accent",
  warn: "bg-warn/15 text-warn",
  danger: "bg-danger/15 text-danger",
  catalog: "bg-source-catalog/15 text-source-catalog",
  computed: "bg-source-computed/15 text-source-computed",
  model: "bg-source-model/15 text-source-model",
  assumption: "bg-source-assumption/15 text-source-assumption",
} as const;

type PillProps = ComponentProps<"span"> & {
  variant?: keyof typeof variantStyles;
  dot?: boolean;
};

export function Pill({
  className,
  variant = "default",
  dot = false,
  children,
  ...props
}: PillProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium",
        variantStyles[variant],
        className,
      )}
      {...props}
    >
      {dot ? (
        <span
          className="size-1.5 shrink-0 rounded-full bg-current"
          aria-hidden
        />
      ) : null}
      {children}
    </span>
  );
}
