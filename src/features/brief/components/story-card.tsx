import { Chip } from "@/components/chip";
import { GlassPanel } from "@/components/glass-panel";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import type { StoryView } from "../view";

/**
 * Une histoire du brief : sa carte (ce qui s'est passé, pourquoi ça compte, le contexte),
 * ou l'extrait de la source tant qu'elle n'en a pas. Le titre mène à la source.
 */
export function StoryCard({ story }: { story: StoryView }) {
  return (
    <GlassPanel as="article" className="px-5.5 py-5">
      <div className="flex flex-wrap items-center gap-2">
        <Chip>
          <span className={cn("size-1.75 rounded-full", story.radar.dot)} aria-hidden="true" />
          {story.radar.label}
        </Chip>
        {story.type && <Chip tone={story.type.warning ? "warning" : "default"}>{story.type.label}</Chip>}
        <span className="ml-auto text-[13px] text-muted-foreground">{story.age}</span>
      </div>
      <h2 className="mt-3 mb-2">
        <a
          href={story.url}
          target="_blank"
          rel="noopener noreferrer"
          className="font-heading text-xl leading-[1.3] font-semibold tracking-[-0.01em] text-heading hover:text-primary"
        >
          {story.title}
        </a>
      </h2>
      {story.card ? (
        <>
          <p className="max-w-[70ch] text-[15px] leading-relaxed text-subtle">{story.card.passe}</p>
          <p className="mt-2 max-w-[70ch] text-[15px] leading-relaxed text-subtle">
            <b className="font-semibold text-white">Pourquoi ça compte.</b> {story.card.pourquoi}
          </p>
          {story.card.contexte && (
            <p className="mt-3 max-w-[70ch] rounded-[10px] bg-white/4 px-3 py-2 text-[13px] text-subtle">
              <span className="text-muted-foreground">Contexte :</span> {story.card.contexte}
            </p>
          )}
        </>
      ) : (
        story.excerpt && <p className="max-w-[70ch] text-[15px] leading-relaxed text-subtle">{story.excerpt}</p>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="flex-1 text-[13px] text-muted-foreground">{story.meta}</span>
        <a
          href={story.url}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(buttonVariants({ variant: "outline" }), "h-10 rounded-[10px] px-3.5 text-foreground hover:text-white")}
        >
          Lire la source
          <span className="sr-only"> (nouvel onglet)</span>
        </a>
      </div>
    </GlassPanel>
  );
}
