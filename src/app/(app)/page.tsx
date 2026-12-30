import Link from "next/link";
import { Suspense } from "react";

import { AppHeader } from "@/components/app-header";
import { GlassPanel } from "@/components/glass-panel";
import { SessionRefresh } from "@/features/auth/components/session-controls";
import { PeriodTabs, RadarFilter } from "@/features/brief/components/brief-controls";
import { CollectionStatus } from "@/features/brief/components/collection-status";
import { StoryCard } from "@/features/brief/components/story-card";
import { TodayLabel } from "@/features/brief/components/today-label";
import { getBrief, getCollectionStatus } from "@/features/brief/queries";
import { briefHref, PERIODS, readBriefParams } from "@/features/brief/view";
import { formatCount, plural } from "@/lib/format";
import { getCurrentUser } from "@/server/session";

// Le brief : les histoires notées par l'IA, choisies selon les règles du diagramme 2 (tes
// sujets d'abord), avec leurs cartes. « Depuis ta dernière visite » arrive au 3.3.

export default function BriefPage({ searchParams }: PageProps<"/">) {
  return (
    <div className="mx-auto flex w-full max-w-295 flex-1 flex-col px-5 pb-12">
      <AppHeader current="brief" />

      <Suspense fallback={<BriefSkeleton />}>
        <Brief searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

// Lit la session, l'URL et la base au moment de la requête : derrière le <Suspense>, l'en-tête
// s'affiche sans l'attendre.
async function Brief({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const [user, params] = await Promise.all([getCurrentUser(), searchParams]);
  const { period, radar, showAll } = readBriefParams(params);
  const now = new Date();
  const [brief, status] = await Promise.all([
    getBrief({ userId: user.id, period, radar, showAll, now }),
    getCollectionStatus(now),
  ]);

  const summary =
    brief.total === 0
      ? "Rien de neuf pour l\u2019instant : les discussions attendent encore leurs votes."
      : showAll
        ? `${plural(brief.total, "histoire notée", "histoires notées")}, de la meilleure à la moins bonne.`
        : `${plural(brief.total, "chose")} à savoir.`;

  return (
    <div className="flex flex-wrap items-start gap-7">
      <main className="flex min-w-0 flex-[999_1_600px] flex-col gap-3.5">
        <div>
          <TodayLabel />
          <h1 className="mt-1 mb-1.5 font-heading text-[34px] leading-[1.1] font-bold tracking-[-0.02em] text-heading">
            {PERIODS[period].label}
          </h1>
          <p className="text-[17px] text-subtle">{summary}</p>
        </div>

        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-3">
          <PeriodTabs period={period} showAll={showAll} />
          {brief.total > 0 && (
            <RadarFilter
              period={period}
              radar={radar}
              showAll={showAll}
              counts={brief.countsByRadar}
              topicsCount={brief.topicsCount}
              hasTopics={brief.hasTopics}
              total={brief.total}
            />
          )}
        </div>

        {brief.stories.map((story) => (
          <StoryCard key={story.id} story={story} hasTopics={brief.hasTopics} />
        ))}

        {brief.total > 0 && brief.stories.length === 0 && (
          <p className="rounded-xl border border-dashed border-input px-4 py-3 text-sm text-muted-foreground">
            Rien ici pour cette période.
          </p>
        )}

        {(showAll || brief.others > 0) && (
          <Link
            href={briefHref({ period, radar, showAll: !showAll })}
            className="mt-1.5 self-center rounded-[10px] border border-input bg-white/4 px-3.5 py-2.5 text-sm font-medium text-foreground hover:bg-white/9 hover:text-white"
          >
            {showAll
              ? "Revenir au brief"
              : brief.others === 1
                ? "Voir l\u2019autre histoire"
                : `Voir les ${formatCount(brief.others)} autres`}
          </Link>
        )}
      </main>

      <aside className="flex min-w-0 flex-[1_1_260px] flex-col gap-4">
        <CollectionStatus status={status} now={now} />
      </aside>
      <SessionRefresh />
    </div>
  );
}

function BriefSkeleton() {
  return (
    <div className="flex flex-wrap items-start gap-7" aria-hidden="true">
      <div className="flex min-w-0 flex-[999_1_600px] flex-col gap-3.5">
        <div className="h-5" />
        <div className="h-10 w-56 rounded-lg bg-white/5" />
        <div className="h-6 w-40 rounded-lg bg-white/4" />
        {[0, 1, 2].map((key) => (
          <GlassPanel key={key} className="h-44" />
        ))}
      </div>
      <GlassPanel className="h-56 min-w-0 flex-[1_1_260px]" />
    </div>
  );
}
