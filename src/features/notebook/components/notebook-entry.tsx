"use client";

import { type ReactNode, useId, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { keepStoryAction } from "@/features/feedback/actions";

import { saveNoteAction } from "../actions";
import { NOTE_MAX } from "../view";

// Une histoire du carnet : ta note (l'ajouter, la modifier), et « Retirer du carnet » avec
// Annuler. L'en-tête (date, radar, titre, ce qu'il faut retenir) est rendu par le serveur.

const link = "inline-flex min-h-8 items-center text-[13px] text-muted-foreground underline-offset-4 hover:text-white hover:underline disabled:opacity-60";

export function NotebookEntry({
  storyId,
  title,
  initialNote,
  children,
}: {
  storyId: string;
  title: string;
  initialNote: string | null;
  children: ReactNode;
}) {
  const [note, setNote] = useState(initialNote);
  const [draft, setDraft] = useState<string | null>(null);
  const [removed, setRemoved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const fieldId = useId();

  const save = (value: string) =>
    startTransition(async () => {
      const result = await saveNoteAction(storyId, value).catch(() => ({ tone: "error" as const, message: "Ça n\u2019a pas marché : réessaie." }));
      if (result.tone === "error") {
        setError(result.message);
        return;
      }
      setNote(result.note);
      setDraft(null);
      setError(null);
    });

  const setKept = (keep: boolean) => {
    setRemoved(!keep);
    setError(null);
    startTransition(async () => {
      const result = await keepStoryAction(storyId, keep).catch(() => ({ tone: "error" as const, message: "Ça n\u2019a pas marché : réessaie." }));
      if (result.tone === "error") {
        setRemoved(keep);
        setError(result.message);
      }
    });
  };

  if (removed) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-white/14 px-4 py-3 text-sm text-muted-foreground">
        <p role="status">
          Retirée du carnet<span className="sr-only"> : {title}</span>. Ta note est gardée si tu annules.
        </p>
        <Button type="button" variant="outline" disabled={pending} onClick={() => setKept(true)} className="h-8.5 px-3">
          Annuler
        </Button>
        {error && <p className="w-full text-[13px] text-destructive-foreground">{error}</p>}
      </div>
    );
  }

  return (
    <div>
      {children}
      {draft === null ? (
        <>
          {note && (
            <p className="mt-2 rounded-[10px] bg-primary/8 px-3 py-2 text-sm whitespace-pre-line text-foreground">
              <span className="text-primary">Ta note :</span> {note}
            </p>
          )}
          <div className="mt-1.5 flex flex-wrap gap-x-4">
            <button type="button" className={link} disabled={pending} onClick={() => setDraft(note ?? "")}>
              {note ? "Modifier ta note" : "Ajouter une note"}
              <span className="sr-only"> : {title}</span>
            </button>
            <button type="button" className={link} disabled={pending} onClick={() => setKept(false)}>
              Retirer du carnet
              <span className="sr-only"> : {title}</span>
            </button>
          </div>
        </>
      ) : (
        <form
          className="mt-2"
          onSubmit={(event) => {
            event.preventDefault();
            save(draft);
          }}
        >
          <label htmlFor={fieldId} className="sr-only">
            Ta note sur « {title} »
          </label>
          <textarea
            id={fieldId}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={NOTE_MAX}
            rows={3}
            autoFocus
            placeholder="Ce que tu veux en retenir, ce que tu dois faire…"
            className="w-full resize-y rounded-[10px] border border-white/14 bg-black/25 px-3 py-2 text-sm text-white placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          />
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={pending} className="h-9 px-3">
              Enregistrer
            </Button>
            <Button type="button" variant="ghost" disabled={pending} onClick={() => setDraft(null)} className="h-9 px-3">
              Annuler
            </Button>
            {note && (
              <button type="button" className={link} disabled={pending} onClick={() => save("")}>
                Effacer la note
              </button>
            )}
            <span className="ml-auto text-xs text-muted-foreground">
              {draft.length} / {NOTE_MAX}
            </span>
          </div>
        </form>
      )}
      {error && (
        <p role="alert" className="mt-1.5 text-[13px] text-destructive-foreground">
          {error}
        </p>
      )}
    </div>
  );
}
