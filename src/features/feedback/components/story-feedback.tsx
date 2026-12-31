"use client";

import { type ReactNode, useEffect, useId, useRef, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import type { DismissReason } from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";

import { clearFeedbackAction, dismissStoryAction, type FeedbackResult, keepStoryAction } from "../actions";
import { dismissedMessage, type FeedbackState, keptMessage, REASONS } from "../view";

// Le bas de la page d'une histoire, comme l'écran Lecteur de la maquette : « Garder dans le
// carnet », « Pas pour moi ▾ » et ses quatre raisons, puis ce que ça change, avec Annuler.
// `children` : le lien vers l'original, rendu par le serveur.

const FAILED: FeedbackResult = { tone: "error", message: "Ça n\u2019a pas marché : réessaie dans un instant." };

function messageOf(state: FeedbackState): string | null {
  if (state.dismissed) return dismissedMessage(state.reason);
  return state.kept ? keptMessage(new Date()) : null;
}

export function StoryFeedback({ storyId, initial, children }: { storyId: string; initial: FeedbackState; children: ReactNode }) {
  const [state, setState] = useState<FeedbackState>(initial);
  const [before, setBefore] = useState<FeedbackState | null>(null);
  const [message, setMessage] = useState<string | null>(() => (initial.dismissed ? dismissedMessage(initial.reason) : null));
  const [error, setError] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const menuId = useId();
  const menuRef = useRef<HTMLDivElement>(null);

  // Le menu se ferme au clic ailleurs et avec Échap.
  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [menuOpen]);

  const apply = (next: FeedbackState, action: () => Promise<FeedbackResult>) => {
    const previous = state;
    setBefore(previous);
    setState(next);
    setMessage(messageOf(next));
    setError(null);
    setMenuOpen(false);
    startTransition(async () => {
      const result = await action().catch(() => FAILED);
      if (result.tone === "error") {
        setState(previous);
        setMessage(messageOf(previous));
        setError(result.message);
      }
    });
  };

  const keep = () => apply({ kept: !state.kept, dismissed: false, reason: null }, () => keepStoryAction(storyId, !state.kept));
  const dismiss = (reason: DismissReason) => apply({ kept: false, dismissed: true, reason }, () => dismissStoryAction(storyId, reason));
  // Annuler revient à l'état d'avant le dernier clic ; sans clic sur cette page, à rien.
  const undo = () => {
    const target = before ?? { kept: false, dismissed: false, reason: null };
    apply(target, () =>
      target.dismissed
        ? dismissStoryAction(storyId, target.reason)
        : target.kept
          ? keepStoryAction(storyId, true)
          : clearFeedbackAction(storyId),
    );
    setBefore(null);
    setMessage(null);
  };

  return (
    <div className="mt-6 border-t border-white/8 pt-4.5">
      {(message || error) && (
        <div
          role="status"
          className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-white/12 bg-white/6 px-4 py-3.5 text-sm"
        >
          <span className={cn(error ? "text-destructive-foreground" : "text-foreground")}>{error ?? message}</span>
          {!error && (
            <Button type="button" variant="outline" disabled={pending} onClick={undo} className="h-8.5 flex-none px-2.5 text-[13px]">
              Annuler
            </Button>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-start gap-2.5">
        <Button
          type="button"
          aria-pressed={state.kept}
          disabled={pending}
          onClick={keep}
          variant={state.kept ? "outline" : "default"}
          className={cn("h-11 rounded-[10px] px-4", state.kept && "border-primary text-primary hover:text-primary")}
        >
          {state.kept ? "Gardée dans le carnet" : "Garder dans le carnet"}
        </Button>
        <div ref={menuRef} className="relative">
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            aria-expanded={menuOpen}
            aria-controls={menuId}
            onClick={() => setMenuOpen((open) => !open)}
            className={cn("h-11 rounded-[10px] px-4", state.dismissed && "border-white/30")}
          >
            Pas pour moi ▾
          </Button>
          {menuOpen && (
            <div
              id={menuId}
              role="group"
              aria-label="Pourquoi pas pour toi ?"
              className="absolute bottom-13 left-0 z-10 flex w-60 flex-col rounded-xl border border-white/14 bg-[#0b2a2f] p-1.5 shadow-[0_20px_50px_rgba(0,0,0,0.5)]"
            >
              {REASONS.map((choice) => (
                <button
                  key={choice.id}
                  type="button"
                  onClick={() => dismiss(choice.id)}
                  aria-pressed={state.dismissed && state.reason === choice.id}
                  className="min-h-10 rounded-lg px-3 text-left text-sm text-foreground hover:bg-white/8"
                >
                  {choice.label}
                </button>
              ))}
            </div>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}
