import Link from "next/link";

import { Chip, chipClassName } from "@/components/chip";
import { GlassPanel } from "@/components/glass-panel";
import { buttonVariants } from "@/components/ui/button";
import { RADARS } from "@/features/brief/view";
import type { Radar } from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";

import { dayLabel, groupByMonth, type NotebookEntry as Entry, notebookHref, sinceLabel } from "../view";
import { NotebookEntry } from "./notebook-entry";

// L'écran « Carnet » de la maquette, à partir de tes histoires gardées : le titre et
// l'export, les filtres par radar, puis les mois. Rendu par le serveur.

export function NotebookView({ entries, timeZone, radar, now }: { entries: Entry[]; timeZone: string; radar: Radar | null; now: Date }) {
  const counts = entries.reduce<Record<Radar, number>>((acc, entry) => ({ ...acc, [entry.story.radar.id]: acc[entry.story.radar.id] + 1 }), {
    WEB: 0,
    MOBILE: 0,
    AI: 0,
  });
  const months = groupByMonth(
    entries.filter((entry) => !radar || entry.story.radar.id === radar),
    timeZone,
  );
  const oldest = entries.reduce<Date | undefined>((min, entry) => (!min || entry.keptAt < min ? entry.keptAt : min), undefined);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-[34px] leading-[1.1] font-bold tracking-[-0.02em] text-heading">Ton carnet</h1>
          <p className="mt-1.5 text-[17px] text-subtle">
            {oldest
              ? `Ce que tu as gardé, mois par mois : ce que tu as appris ${sinceLabel(oldest, now, timeZone)}.`
              : "Ce que tu gardes depuis le brief, rangé mois par mois, avec tes notes."}
          </p>
        </div>
        {entries.length > 0 && (
          <a
            href="/carnet/export"
            download
            className={cn(buttonVariants({ variant: "outline" }), "h-10 rounded-[10px] px-3.5 text-foreground hover:text-white")}
          >
            Exporter en Markdown
          </a>
        )}
      </div>

      {entries.length === 0 ? (
        <GlassPanel className="mt-6 p-5.5 text-subtle">
          Rien de gardé pour l&apos;instant. « Garder » sur une histoire du brief la range ici, dans le mois en cours ; tu pourras y ajouter
          une note. <Link href="/">Retour au brief</Link>
        </GlassPanel>
      ) : (
        <>
          <nav aria-label="Filtrer par radar" className="mt-5.5 mb-1.5 flex flex-wrap gap-1.5">
            {[{ id: null, label: "Tout", count: entries.length }, ...RADARS.map((r) => ({ id: r.id, label: r.label, count: counts[r.id] }))].map(
              (option) => (
                <Link
                  key={option.label}
                  href={notebookHref(option.id)}
                  aria-current={radar === option.id ? "true" : undefined}
                  className={chipClassName(radar === option.id ? "accent" : "default", "min-h-8.5 px-3 text-[13px] hover:text-white")}
                >
                  {option.label} <span className="opacity-70">{option.count}</span>
                </Link>
              ),
            )}
          </nav>
          {months.length === 0 && <p className="mt-6 text-subtle">Rien de gardé dans ce radar pour l&apos;instant.</p>}
          {months.map((month) => (
            <section key={month.key} aria-labelledby={`mois-${month.key}`} className="mt-6.5">
              <div className="flex items-baseline justify-between gap-3 border-b border-white/8 pb-2.5">
                <h2 id={`mois-${month.key}`} className="font-heading text-xl leading-tight font-bold text-heading">
                  {month.name}
                </h2>
                <span className="text-[13px] text-muted-foreground">{month.countLabel}</span>
              </div>
              <ul>
                {month.entries.map(({ story, keptAt, note }) => (
                  <li key={story.id} className="grid grid-cols-[64px_minmax(0,1fr)] gap-3.5 border-b border-white/5 py-3.5">
                    <span className="pt-0.5 font-mono text-[13px] text-muted-foreground">{dayLabel(keptAt, timeZone)}</span>
                    <NotebookEntry storyId={story.id} title={story.title} initialNote={note}>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={cn("size-1.75 rounded-full", story.radar.dot)} aria-hidden="true" />
                        <span className="text-[13px] text-muted-foreground">{story.radar.label}</span>
                        {story.topics.length > 0 && <Chip tone="accent">Tes sujets : {story.topics.join(", ")}</Chip>}
                      </div>
                      <Link
                        href={`/histoires/${story.id}`}
                        className="mt-1 block text-base leading-[1.35] font-semibold text-heading no-underline hover:text-primary"
                      >
                        {story.title}
                      </Link>
                      {(story.card?.passe ?? story.excerpt) && (
                        <p className="mt-1 text-sm text-subtle">{story.card?.passe ?? story.excerpt}</p>
                      )}
                    </NotebookEntry>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
    </>
  );
}
