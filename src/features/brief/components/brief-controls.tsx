import Link from "next/link";

import { chipClassName } from "@/components/chip";
import { GlassPanel } from "@/components/glass-panel";
import type { Radar } from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";

import { type BriefFilter, type BriefPeriod, briefHref, PERIODS, RADARS } from "../view";

// La période et le radar sont dans l'URL : un lien par choix, comme les onglets de la
// maquette, sans JavaScript côté navigateur.

export function PeriodTabs({ period, showAll }: { period: BriefPeriod; showAll: boolean }) {
  return (
    <GlassPanel as="nav" aria-label="Période" className="inline-flex gap-1 rounded-xl p-1">
      {(Object.keys(PERIODS) as BriefPeriod[]).map((id) => (
        <Link
          key={id}
          href={briefHref({ period: id, showAll })}
          aria-current={period === id ? "page" : undefined}
          className={cn(
            "inline-flex min-h-10 items-center rounded-[9px] px-3.5 text-sm font-medium text-muted-foreground hover:text-white",
            period === id && "bg-white/10 text-white",
          )}
        >
          {PERIODS[id].label}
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
}: {
  period: BriefPeriod;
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
          href={briefHref({ period, radar: option.id, showAll })}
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
