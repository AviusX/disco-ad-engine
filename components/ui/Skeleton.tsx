"use client";

import { m } from "motion/react";
import type { ComponentProps } from "react";

import { useMotionSafe } from "@/components/motion/variants";
import { cn } from "@/lib/utils";

type SkeletonProps = ComponentProps<"div">;

export function Skeleton({ className, ...props }: SkeletonProps) {
  const motionSafe = useMotionSafe();

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-md bg-raised",
        className,
      )}
      aria-hidden
      {...props}
    >
      {motionSafe ? (
        <m.div
          className="absolute inset-0 bg-gradient-to-r from-transparent via-overlay to-transparent"
          initial={{ x: "-100%" }}
          animate={{ x: "100%" }}
          transition={{
            duration: 1.4,
            ease: "easeInOut",
            repeat: Infinity,
          }}
        />
      ) : null}
    </div>
  );
}
