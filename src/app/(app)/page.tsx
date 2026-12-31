import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AppHeader } from "@/components/app-header";
import { GlassPanel } from "@/components/glass-panel";
import { SessionRefresh } from "@/features/auth/components/session-controls";
import { PeriodTabs, RadarFilter } from "@/features/brief/components/brief-controls";
import { CollectionStatus } from "@/features/brief/components/collection-status";
import { StoryCard } from "@/features/brief/components/story-card";
import { TodayLabel } from "@/features/brief/components/today-label";
import { VisitTracker } from "@/features/brief/components/visit-tracker";
import { getBrief, getBriefSettings, getCollectionStatus } from "@/features/brief/queries";
import { type BriefPeriod, briefHref, catchUpLabels, PERIODS, readBriefParams } from "@/features/brief/view";
import { catchUpStart, catchUpTab } from "@/features/brief/visit";
import { formatCount, plural } from "@/lib/format";
import { getCurrentUser } from "@/server/session";

// Le brief : les histoires notées par l'IA, choisies selon les règles du diagramme 2 (tes
// sujets d'abord), avec leurs cartes. Après plus d'un jour d'absence, la vue « Depuis ta
// dernière visite » en garde les 15 meilleures ; elle s'ouvre d'elle-même après 3 jours.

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
  const settings = await getBriefSettings(user.id);
  // Le premier lancement d'abord : radars, sujets, taille du brief.
  if (!settings.onboardedAt) redirect("/bienvenue");

  const now = new Date();
  const start = catchUpStart(settings, now);
  const catchUp = catchUpTab(start, now);
  const defaultPeriod: BriefPeriod = catchUp.isDefault ? "since" : "today";
  const { period, radar, showAll } = readBriefParams(params, { defaultPeriod, canCatchUp: catchUp.visible });
  const [brief, status] = await Promise.all([
    getBrief({ userId: user.id, settings, period, catchUpSince: start, radar, showAll, now }),
    getCollectionStatus(now),
  ]);

  const labels = catchUpLabels(catchUp.days);
  const tabs = [
    ...(catchUp.visible ? [{ id: "since" as const, label: labels.tab }] : []),
    { id: "today" as const, label: PERIODS.today.label },
    { id: "week" as const, label: PERIODS.week.label },
  ];
  const onTopics = brief.hasTopics && brief.topicsCount > 0 ? `, dont ${plural(brief.topicsCount, "qui touche", "qui touchent")} tes sujets` : "";
  const summary =
    brief.total === 0
      ? "Rien de neuf pour l\u2019instant : les discussions attendent encore leurs votes."
      : showAll
        ? `${plural(brief.total, "histoire notée", "histoires notées")}, de la meilleure à la moins bonne.`
        : `${plural(brief.total, "chose")} à savoir${onTopics}.`;

  return (
    <div className="flex flex-wrap items-start gap-7">
      <main className="flex min-w-0 flex-[999_1_600px] flex-col gap-3.5">
        <div>
          <TodayLabel />
          <h1 className="mt-1 mb-1.5 font-heading text-[34px] leading-[1.1] font-bold tracking-[-0.02em] text-heading">
            {period === "since" ? labels.title : PERIODS[period].label}
          </h1>
          <p className="text-[17px] text-subtle">{summary}</p>
        </div>

        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-3">
          <PeriodTabs period={period} showAll={showAll} tabs={tabs} defaultPeriod={defaultPeriod} />
          {brief.total > 0 && (
            <RadarFilter
              period={period}
              radar={radar}
              showAll={showAll}
              counts={brief.countsByRadar}
              topicsCount={brief.topicsCount}
              hasTopics={brief.hasTopics}
              total={brief.total}
              defaultPeriod={defaultPeriod}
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
            href={briefHref({ period, radar, showAll: !showAll, defaultPeriod })}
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
        {brief.absence && (
          <GlassPanel as="section" aria-labelledby="absence-title" className="p-4.5">
            <h2 id="absence-title" className="font-heading text-lg leading-tight font-semibold text-heading">
              Pendant ton absence
            </h2>
            <p className="mt-2 text-sm text-subtle">
              {plural(brief.absence.items, "article lu", "articles lus")} pour toi,{" "}
              {plural(brief.absence.scored, "histoire notée", "histoires notées")} par l&apos;IA,{" "}
              {plural(brief.total, "retenue", "retenues")} ici.
            </p>
          </GlassPanel>
        )}
        <CollectionStatus status={status} now={now} />
      </aside>
      <SessionRefresh />
      <VisitTracker />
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
