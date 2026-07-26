"use client";

import { AnimatePresence, m } from "motion/react";
import { useId, useState, type ComponentProps, type ReactNode } from "react";

import { useMotionSafe } from "@/components/motion/variants";
import { cn } from "@/lib/utils";

type DisclosureProps = Omit<ComponentProps<"div">, "title" | "children"> & {
  title: ReactNode;
  children: ReactNode;
  defaultOpen?: boolean;
};

export function Disclosure({
  title,
  children,
  defaultOpen = false,
  className,
  ...props
}: DisclosureProps) {
  const [open, setOpen] = useState(defaultOpen);
  const reactId = useId();
  const panelId = `${reactId}-panel`;
  const motionSafe = useMotionSafe();

  return (
    <div className={cn("border-b border-line", className)} {...props}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "flex w-full items-center justify-between gap-3 py-3 text-left text-sm font-medium text-ink",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas",
        )}
      >
        <span>{title}</span>
        <m.span
          aria-hidden
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ duration: motionSafe ? 0.2 : 0 }}
          className="inline-flex text-faint"
        >
          <ChevronIcon />
        </m.span>
      </button>

      <AnimatePresence initial={false}>
        {open ? (
          <m.div
            id={panelId}
            key="content"
            initial={motionSafe ? { height: 0, opacity: 0 } : false}
            // Height is the one permitted exception to the transform-only rule:
            // collapse/expand has no compositor-only alternative. Motion's
            // height: "auto" measurement handles this correctly.
            animate={{ height: "auto", opacity: 1 }}
            exit={
              motionSafe ? { height: 0, opacity: 0 } : { opacity: 0 }
            }
            transition={{
              duration: motionSafe ? 0.25 : 0,
              ease: [0.16, 1, 0.3, 1],
            }}
            className="overflow-hidden"
          >
            <div className="pb-3 text-sm text-muted">{children}</div>
          </m.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function ChevronIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M3.5 5.25L7 8.75L10.5 5.25"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
