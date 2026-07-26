import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/utils";

type SectionHeadingProps = Omit<ComponentProps<"div">, "title" | "children"> & {
  title: ReactNode;
  count?: number;
  description?: ReactNode;
  actions?: ReactNode;
};

export function SectionHeading({
  title,
  count,
  description,
  actions,
  className,
  ...props
}: SectionHeadingProps) {
  return (
    <div
      className={cn("mb-5 flex items-start justify-between gap-4", className)}
      {...props}
    >
      <div className="min-w-0 space-y-1">
        <div className="flex items-center gap-2">
          <h2 className="text-xs font-medium uppercase tracking-[0.14em] text-faint">
            {title}
          </h2>
          {count != null ? (
            <span className="tnum rounded-full bg-raised px-1.5 py-0.5 text-[10px] text-muted">
              {count}
            </span>
          ) : null}
        </div>
        {description ? (
          <p className="text-sm text-muted">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="shrink-0">{actions}</div> : null}
    </div>
  );
}
