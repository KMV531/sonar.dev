"use client";

import { useState, useTransition } from "react";

import type { BriefSize, Radar } from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";

import { updateBriefSizeAction, updateRadarsAction } from "../actions";
import { RADAR_CHOICES, type SettingsResult, SIZE_CHOICES } from "../view";

// Les sections « Radars » et « Ton brief » de Réglages, comme dans la maquette : un clic
// enregistre tout de suite.

function Status({ result }: { result: SettingsResult | null }) {
  return (
    <p role="status" className={cn("mt-2.5 min-h-5 text-[13px]", result?.tone === "error" ? "text-destructive-foreground" : "text-primary")}>
      {result?.message}
    </p>
  );
}

/** Un interrupteur de la maquette : piste verte et pastille blanche. */
export function SwitchTrack({ on }: { on: boolean }) {
  return (
    <span aria-hidden="true" className={cn("relative h-6.5 w-11 flex-none rounded-full transition-colors", on ? "bg-primary" : "bg-white/18")}>
      <span className={cn("absolute top-0.75 size-5 rounded-full bg-white transition-[left]", on ? "left-5.25" : "left-0.75")} />
    </span>
  );
}

export function RadarSettings({ radars, sourceCounts }: { radars: Radar[]; sourceCounts: Record<Radar, number> }) {
  const [result, setResult] = useState<SettingsResult | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div>
      <ul>
        {RADAR_CHOICES.map((choice) => {
          const on = radars.includes(choice.id);
          return (
            <li key={choice.id}>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    const next = on ? radars.filter((id) => id !== choice.id) : [...radars, choice.id];
                    setResult(await updateRadarsAction(next));
                  })
                }
                className="flex min-h-13.5 w-full items-center justify-between gap-4 border-t border-white/7 py-2 text-left disabled:opacity-60"
              >
                <span className="flex items-center gap-2.5">
                  <span className={cn("size-2.25 rounded-full", choice.dot)} aria-hidden="true" />
                  <span>
                    <span className="block text-[15px] text-foreground">{choice.label}</span>
                    <span className="text-[13px] text-muted-foreground">
                      {choice.description} {sourceCounts[choice.id]} sources.
                    </span>
                  </span>
                </span>
                <SwitchTrack on={on} />
              </button>
            </li>
          );
        })}
      </ul>
      <Status result={result} />
    </div>
  );
}

export function BriefSizeSettings({ size }: { size: BriefSize }) {
  const [result, setResult] = useState<SettingsResult | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div>
      <div role="radiogroup" aria-label="Taille du brief" className="flex flex-wrap gap-2.5">
        {SIZE_CHOICES.map((choice) => {
          const on = choice.id === size;
          return (
            <button
              key={choice.id}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={pending}
              onClick={() => startTransition(async () => setResult(await updateBriefSizeAction(choice.id)))}
              className={cn(
                "flex-[1_1_140px] rounded-xl border px-3.5 py-3 text-left disabled:opacity-60",
                on ? "border-primary" : "border-white/12 hover:bg-white/4",
              )}
            >
              <span className={cn("block font-semibold", on ? "text-primary" : "text-foreground")}>{choice.label}</span>
              <span className="text-[13px] text-muted-foreground">{choice.hint}</span>
            </button>
          );
        })}
      </div>
      <Status result={result} />
    </div>
  );
}
