import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { AppHeader } from "@/components/app-header";
import { Chip } from "@/components/chip";
import { GlassPanel } from "@/components/glass-panel";
import { buttonVariants } from "@/components/ui/button";
import { SessionRefresh } from "@/features/auth/components/session-controls";
import { VisitTracker } from "@/features/brief/components/visit-tracker";
import { StoryFeedback } from "@/features/feedback/components/story-feedback";
import { StoryDetails } from "@/features/stories/components/story-details";
import { getStory } from "@/features/stories/queries";
import { cn } from "@/lib/utils";
import { getCurrentUser } from "@/server/session";

// Une histoire en pleine page (étape 2.3), comme l'écran Lecteur de la maquette. Son
// détail s'écrit à la première ouverture. En bas : Garder, Pas pour moi (étape 5.1) et
// l'original.

export const metadata = { title: "Une histoire" };

export default function StoryPage({ params }: PageProps<"/histoires/[id]">) {
  return (
    <div className="mx-auto flex w-full max-w-295 flex-1 flex-col px-5 pb-12">
      <AppHeader />
      <Suspense fallback={<StorySkeleton />}>
        <Story params={params} />
      </Suspense>
    </div>
  );
}

async function Story({ params }: Pick<PageProps<"/histoires/[id]">, "params">) {
  const [{ id }, user] = await Promise.all([params, getCurrentUser()]);
  const story = await getStory(id, user.id, new Date());
  if (!story) notFound();

  return (
    <GlassPanel as="article" className="mx-auto w-full max-w-165 px-6 pt-6 pb-8 sm:px-8">
      <Link href="/" className="text-[13px] text-muted-foreground no-underline hover:text-white">
        ← Retour au brief
      </Link>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <Chip>
          <span className={cn("size-1.75 rounded-full", story.radar.dot)} aria-hidden="true" />
          {story.radar.label}
        </Chip>
        {story.type && <Chip tone={story.type.warning ? "warning" : "default"}>{story.type.label}</Chip>}
        {story.topics.length > 0 && <Chip tone="accent">Tes sujets : {story.topics.join(", ")}</Chip>}
        <span className="text-[13px] text-muted-foreground">{story.age}</span>
      </div>
      <h1 className="mt-3 font-heading text-[30px] leading-[1.2] font-bold tracking-[-0.015em] text-white">{story.title}</h1>
      <p className="mt-2.5 text-[13px] text-muted-foreground">{story.meta}</p>

      <Suspense fallback={<DetailsSkeleton />}>
        <StoryDetails storyId={story.id} card={story.card} />
      </Suspense>

      <StoryFeedback storyId={story.id} initial={story.feedback}>
        <a
          href={story.url}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(buttonVariants({ variant: "outline" }), "h-11 rounded-[10px] px-4 text-foreground hover:text-white")}
        >
          Lire l&apos;original ↗<span className="sr-only"> (nouvel onglet)</span>
        </a>
      </StoryFeedback>
      <SessionRefresh />
      <VisitTracker />
    </GlassPanel>
  );
}

function DetailsSkeleton() {
  return (
    <div role="status" className="mt-5 flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">L&apos;IA lit les sources et écrit le détail…</p>
      <div className="h-6 w-full rounded-lg bg-white/5" />
      <div className="h-6 w-4/5 rounded-lg bg-white/5" />
      <div className="mt-3 h-24 w-full rounded-xl bg-white/4" />
    </div>
  );
}

function StorySkeleton() {
  return <GlassPanel className="mx-auto h-96 w-full max-w-165" aria-hidden="true" />;
}
