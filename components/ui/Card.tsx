import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

type CardProps = ComponentProps<"div"> & {
  interactive?: boolean;
};

export function Card({
  className,
  interactive = false,
  ...props
}: CardProps) {
  return (
    <div
      className={cn(
        "rounded-xl border border-line bg-surface",
        interactive &&
          "transition-colors hover:border-line-strong hover:bg-raised",
        className,
      )}
      {...props}
    />
  );
}
