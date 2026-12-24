import type { ComponentPropsWithoutRef, ElementType } from "react";

import { cn } from "@/lib/utils";

type GlassPanelProps<T extends ElementType> = {
  as?: T;
} & Omit<ComponentPropsWithoutRef<T>, "as">;

/** Le panneau en verre de la maquette. `as` choisit la balise : section, article, aside… */
export function GlassPanel<T extends ElementType = "div">({
  as,
  className,
  ...props
}: GlassPanelProps<T>) {
  const Tag: ElementType = as ?? "div";
  return <Tag className={cn("glass rounded-2xl border", className)} {...props} />;
}
