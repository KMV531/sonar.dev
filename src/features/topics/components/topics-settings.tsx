"use client";

import { XIcon } from "lucide-react";
import { useId, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";

import { addTopicAction, removeTopicAction, type TopicActionResult, updateTopicAction } from "../actions";
import type { TopicSetting, TopicsSettings } from "../view";

// La section « Tes sujets » de Réglages, comme dans la maquette : ajouter un sujet, le
// retirer d'un clic sur ×, ou ouvrir ses alias en cliquant sur son nom.

const pill = "inline-flex min-h-9 items-center rounded-full border text-sm font-medium";

export function TopicsSettingsPanel({ settings }: { settings: TopicsSettings }) {
  const [result, setResult] = useState<TopicActionResult | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  // Ce qui tourne, pour le bon libellé : un ajout inconnu du catalogue peut prendre quelques secondes.
  const [running, setRunning] = useState<"add" | "remove" | "update" | null>(null);
  const pending = running !== null;
  const inputId = useId();

  // Attendue par les formulaires : ils ne se vident qu'une fois la réponse arrivée, avec la
  // page déjà rafraîchie par l'action.
  const perform = async (kind: NonNullable<typeof running>, action: () => Promise<TopicActionResult>, after?: () => void) => {
    setRunning(kind);
    try {
      const outcome = await action();
      setResult(outcome);
      if (outcome.tone === "ok") after?.();
    } catch {
      setResult({ tone: "error", message: "Ça n\u2019a pas marché : réessaie dans un instant." });
    } finally {
      setRunning(null);
    }
  };
  const run = (...args: Parameters<typeof perform>) => startTransition(() => perform(...args));

  const all = [...settings.watched, ...settings.newsOnly];
  const selected = all.find((topic) => topic.id === selectedId) ?? null;

  const chips = (topics: TopicSetting[]) => (
    <ul className="flex flex-wrap gap-2">
      {topics.map((topic) => (
        <li key={topic.id} className={cn(pill, "border-primary/55 bg-primary/10 text-primary")}>
          <button
            type="button"
            onClick={() => setSelectedId(selectedId === topic.id ? null : topic.id)}
            aria-expanded={selectedId === topic.id}
            aria-controls="topic-editor"
            className="min-h-9 rounded-l-full py-1 pr-1.5 pl-3.25 hover:text-primary-hover"
          >
            {topic.name}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => run("remove", () => removeTopicAction(topic.id), () => setSelectedId(null))}
            aria-label={`Retirer ${topic.name}`}
            className="inline-flex size-9 items-center justify-center rounded-r-full opacity-75 hover:opacity-100 disabled:opacity-40"
          >
            <XIcon className="size-3.5" aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="flex flex-col">
      <form action={(formData) => perform("add", () => addTopicAction(formData))} className="flex flex-wrap gap-2">
        <Label htmlFor={inputId} className="sr-only">
          Ajouter un sujet
        </Label>
        <Input
          id={inputId}
          name="name"
          required
          minLength={2}
          maxLength={60}
          autoComplete="off"
          placeholder="Laravel, WebGPU, agents IA…"
          className="h-10 min-w-0 flex-[1_1_200px] text-[15px]"
        />
        <Button type="submit" disabled={pending} className="h-10 px-3.5">
          {running === "add" ? "Préparation…" : "Ajouter"}
        </Button>
      </form>

      <p
        role="status"
        className={cn(
          "mt-2.5 min-h-5 text-[13px]",
          result?.tone === "error" ? "text-destructive-foreground" : result?.tone === "info" ? "text-subtle" : "text-primary",
        )}
      >
        {running === "add" ? "Un sujet inconnu du catalogue passe par Groq, puis par GitHub et son registre : quelques secondes." : result?.message}
      </p>

      {all.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">Aucun sujet pour l&apos;instant : tout le brief est de la culture générale.</p>
      ) : (
        <>
          {settings.watched.length > 0 && (
            <>
              <h3 className="mt-3.5 mb-2 text-[13px] font-normal text-muted-foreground">Versions et failles suivies</h3>
              {chips(settings.watched)}
            </>
          )}
          {settings.newsOnly.length > 0 && (
            <>
              <h3 className="mt-4 mb-2 text-[13px] font-normal text-muted-foreground">
                Actus seulement : pas de dépôt officiel à surveiller
              </h3>
              {chips(settings.newsOnly)}
            </>
          )}
        </>
      )}

      {selected && (
        <TopicEditor
          // Remonté quand ses alias changent : les champs repartent des valeurs enregistrées.
          key={`${selected.id}:${selected.aliases.join(",")}:${selected.contextTerms.join(",")}`}
          topic={selected}
          pending={pending}
          saving={running === "update"}
          onSave={(aliases, contextTerms) => perform("update", () => updateTopicAction(selected.id, aliases, contextTerms))}
          onClose={() => setSelectedId(null)}
        />
      )}

      {settings.suggestions.length > 0 && (
        <>
          <h3 className="mt-4.5 mb-2 text-[13px] font-normal text-muted-foreground">Suggestions</h3>
          <ul className="flex flex-wrap gap-2">
            {settings.suggestions.map((name) => (
              <li key={name}>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    const formData = new FormData();
                    formData.set("name", name);
                    run("add", () => addTopicAction(formData));
                  }}
                  className={cn(pill, "border-input px-3.25 text-subtle hover:bg-white/6 hover:text-white disabled:opacity-40")}
                >
                  + {name}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** Les alias et mots de contexte d'un sujet, et ce que sonar suit pour lui. */
function TopicEditor({
  topic,
  pending,
  saving,
  onSave,
  onClose,
}: {
  topic: TopicSetting;
  pending: boolean;
  saving: boolean;
  onSave: (aliases: string, contextTerms: string) => Promise<void>;
  onClose: () => void;
}) {
  const aliasesId = useId();
  const contextId = useId();
  return (
    <form
      id="topic-editor"
      aria-label={`Modifier ${topic.name}`}
      action={(formData) => onSave(String(formData.get("aliases") ?? ""), String(formData.get("context") ?? ""))}
      className="mt-4 flex flex-col gap-3.5 rounded-xl border border-input bg-black/20 p-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-heading text-base font-semibold text-heading">{topic.name}</h3>
        <span className="text-[13px] text-muted-foreground">
          {topic.storiesThisWeek === 0
            ? "Aucune histoire cette semaine"
            : `${plural(topic.storiesThisWeek, "histoire")} cette semaine`}
        </span>
      </div>
      <ul className="flex flex-col gap-1 text-[13px] text-subtle">
        {topic.watches.map((watch) => (
          <li key={watch}>{watch}</li>
        ))}
      </ul>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={aliasesId}>Alias</Label>
        <Input
          id={aliasesId}
          name="aliases"
          defaultValue={topic.aliases.join(", ")}
          aria-describedby={`${aliasesId}-hint`}
          className="h-10 text-[15px]"
        />
        <p id={`${aliasesId}-hint`} className="text-xs text-muted-foreground">
          Séparés par des virgules, écrits comme dans un titre : les majuscules comptent (« React », pas « react »).
        </p>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={contextId}>Mots de contexte</Label>
        <Input
          id={contextId}
          name="context"
          defaultValue={topic.contextTerms.join(", ")}
          aria-describedby={`${contextId}-hint`}
          className="h-10 text-[15px]"
        />
        <p id={`${contextId}-hint`} className="text-xs text-muted-foreground">
          Seulement si un alias est ambigu : il en faudra un dans le texte. Vide sinon.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending} className="h-10 px-3.5">
          {saving ? "Enregistrement…" : "Enregistrer"}
        </Button>
        <Button type="button" variant="ghost" onClick={onClose} className="h-10 px-3.5">
          Fermer
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Le dépôt et les paquets viennent du catalogue ou de la vérification : ils ne se modifient pas ici.
      </p>
    </form>
  );
}
