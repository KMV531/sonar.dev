import Link from "next/link";

import { chipClassName } from "@/components/chip";
import { GlassPanel } from "@/components/glass-panel";
import type { Radar } from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";

import { type BriefFilter, type BriefPeriod, briefHref, RADARS } from "../view";

// La période et le radar sont dans l'URL : un lien par choix, comme les onglets de la
// maquette, sans JavaScript côté navigateur.

/** Les onglets de période. « Depuis ta visite » n'y est qu'après plus d'un jour d'absence. */
export function PeriodTabs({
  period,
  showAll,
  tabs,
  defaultPeriod,
}: {
  period: BriefPeriod;
  showAll: boolean;
  tabs: { id: BriefPeriod; label: string }[];
  defaultPeriod: BriefPeriod;
}) {
  return (
    <GlassPanel as="nav" aria-label="Période" className="inline-flex flex-wrap gap-1 rounded-xl p-1">
      {tabs.map(({ id, label }) => (
        <Link
          key={id}
          href={briefHref({ period: id, showAll, defaultPeriod })}
          aria-current={period === id ? "page" : undefined}
          className={cn(
            "inline-flex min-h-10 items-center rounded-[9px] px-3.5 text-sm font-medium text-muted-foreground hover:text-white",
            period === id && "bg-white/10 text-white",
          )}
        >
          {label}
        </Link>
      ))}
    </GlassPanel>
  );
}

export function RadarFilter({
  period,
  radar,
  showAll,
  counts,
  topicsCount,
  hasTopics,
  total,
  defaultPeriod,
}: {
  period: BriefPeriod;
  defaultPeriod: BriefPeriod;
  radar: BriefFilter | null;
  showAll: boolean;
  counts: Record<Radar, number>;
  topicsCount: number;
  hasTopics: boolean;
  total: number;
}) {
  const options: { id: BriefFilter | null; label: string; count: number }[] = [
    { id: null, label: "Tout", count: total },
    ...RADARS.map((r) => ({ id: r.id, label: r.label, count: counts[r.id] })),
    ...(hasTopics ? [{ id: "TOPICS" as const, label: "Tes sujets", count: topicsCount }] : []),
  ];
  return (
    <nav aria-label="Filtrer par radar" className="flex flex-wrap gap-1.5">
      {options.map((option) => (
        <Link
          key={option.label}
          href={briefHref({ period, radar: option.id, showAll, defaultPeriod })}
          aria-current={radar === option.id ? "true" : undefined}
          className={chipClassName(
            radar === option.id ? "accent" : "default",
            "min-h-8.5 px-3 text-[13px] hover:text-white",
          )}
        >
          {option.label} <span className="opacity-70">{option.count}</span>
        </Link>
      ))}
    </nav>
  );
}
