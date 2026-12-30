import type { ComponentPropsWithoutRef } from "react";

import { cn } from "@/lib/utils";

export type ChipTone = "default" | "accent" | "warning" | "muted";

const tones: Record<ChipTone, string> = {
  default: "border-input text-subtle",
  accent: "border-primary/55 text-primary",
  warning: "border-destructive/55 text-destructive-foreground",
  muted: "border-input text-muted-foreground",
};

/** La pastille arrondie de la maquette : radar, type, sujet… */
export function chipClassName(tone: ChipTone = "default", className?: string) {
  return cn(
    "inline-flex items-center gap-1.5 rounded-full border bg-transparent px-2.25 py-1.5 text-xs leading-none whitespace-nowrap",
    tones[tone],
    className,
  );
}

export function Chip({ tone, className, ...props }: ComponentPropsWithoutRef<"span"> & { tone?: ChipTone }) {
  return <span className={chipClassName(tone, className)} {...props} />;
}
