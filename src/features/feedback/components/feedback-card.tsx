"use client";

import Link from "next/link";
import { type ReactNode, useState, useTransition } from "react";

import { GlassPanel } from "@/components/glass-panel";
import { Button, buttonVariants } from "@/components/ui/button";
import type { DismissReason } from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";

import { clearFeedbackAction, dismissStoryAction, type FeedbackResult, keepStoryAction } from "../actions";
import { dismissedMessage, type FeedbackState, REASONS } from "../view";

// Une histoire du brief avec « Garder » et « Pas pour moi », comme la maquette : la carte
// masquée laisse une ligne pour dire pourquoi, ou annuler. Le contenu de la carte est rendu
// par le serveur (story-card.tsx) et passé en enfant.

const FAILED: FeedbackResult = { tone: "error", message: "Ça n\u2019a pas marché : réessaie dans un instant." };

export function FeedbackCard({
  storyId,
  title,
  meta,
  initial,
  children,
}: {
  storyId: string;
  title: string;
  meta: string;
  initial: FeedbackState;
  children: ReactNode;
}) {
  const [state, setState] = useState<FeedbackState>(initial);
  // Ce qu'« Annuler » rétablit : gardée ou non, avant « Pas pour moi ».
  const [keptBefore, setKeptBefore] = useState(initial.kept);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // Le changement s'affiche tout de suite ; un échec le défait.
  const apply = (next: FeedbackState, action: () => Promise<FeedbackResult>) => {
    const previous = state;
    setState(next);
    setError(null);
    startTransition(async () => {
      const result = await action().catch(() => FAILED);
      if (result.tone === "error") {
        setState(previous);
        setError(result.message);
      }
    });
  };

  const keep = () => apply({ ...state, kept: !state.kept }, () => keepStoryAction(storyId, !state.kept));
  const dismiss = (reason: DismissReason | null) => {
    if (!state.dismissed) setKeptBefore(state.kept);
    apply({ kept: false, dismissed: true, reason }, () => dismissStoryAction(storyId, reason));
  };
  const undo = () =>
    apply({ kept: keptBefore, dismissed: false, reason: null }, () =>
      keptBefore ? keepStoryAction(storyId, true) : clearFeedbackAction(storyId),
    );

  if (state.dismissed) {
    return (
      <div className="flex flex-col gap-3 rounded-xl border border-dashed border-white/14 px-4 py-3 text-sm text-muted-foreground">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p role="status">
            <span className="sr-only">{title} : </span>
            {dismissedMessage(state.reason)}
          </p>
          <Button type="button" variant="outline" disabled={pending} onClick={undo} className="h-8.5 px-3">
            Annuler
          </Button>
        </div>
        {!state.reason && (
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Pourquoi pas pour toi ?">
            <span className="mr-1">Pourquoi ?</span>
            {REASONS.map((choice) => (
              <button
                key={choice.id}
                type="button"
                disabled={pending}
                onClick={() => dismiss(choice.id)}
                className="inline-flex min-h-8.5 items-center rounded-full border border-input px-3 text-[13px] text-subtle hover:text-white disabled:opacity-60"
              >
                {choice.label}
              </button>
            ))}
          </div>
        )}
        {error && <p className="text-[13px] text-destructive-foreground">{error}</p>}
      </div>
    );
  }

  return (
    <GlassPanel as="article" className="px-5.5 py-5">
      {children}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="flex-1 text-[13px] text-muted-foreground">{meta}</span>
        <Button
          type="button"
          variant="outline"
          aria-pressed={state.kept}
          disabled={pending}
          onClick={keep}
          className={cn("h-10 rounded-[10px] px-3.5", state.kept && "border-primary text-primary hover:text-primary")}
        >
          {state.kept ? "Gardée dans le carnet" : "Garder"}
          <span className="sr-only"> : {title}</span>
        </Button>
        <Button type="button" variant="outline" disabled={pending} onClick={() => dismiss(null)} className="h-10 rounded-[10px] px-3.5">
          Pas pour moi
          <span className="sr-only"> : {title}</span>
        </Button>
        <Link
          href={`/histoires/${storyId}`}
          className={cn(buttonVariants({ variant: "outline" }), "h-10 rounded-[10px] px-3.5 text-foreground hover:text-white")}
        >
          Tout lire
          <span className="sr-only"> : {title}</span>
        </Link>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-[13px] text-destructive-foreground">
          {error}
        </p>
      )}
    </GlassPanel>
  );
}
