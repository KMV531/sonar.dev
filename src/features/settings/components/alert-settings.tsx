"use client";

import { useOptimistic, useState, useTransition } from "react";

import { cn } from "@/lib/utils";

import { updateAlertSettingAction } from "../actions";
import { ALERT_CHOICES, type AlertSetting, type AlertSettings, alertInactiveReason, type SettingsResult } from "../view";
import { SwitchTrack } from "./brief-settings";

// Les cinq interrupteurs des alertes, comme la maquette : dans Réglages, un clic enregistre
// tout de suite ; dans /bienvenue, ils sont enregistrés à la fin avec le reste.

export function AlertSwitches({
  values,
  onToggle,
  disabled = false,
}: {
  values: AlertSettings;
  onToggle: (id: AlertSetting) => void;
  disabled?: boolean;
}) {
  return (
    <ul>
      {ALERT_CHOICES.map((choice) => {
        const on = values[choice.id];
        const inactive = alertInactiveReason(choice.id, values);
        return (
          <li key={choice.id}>
            <button
              type="button"
              role="switch"
              aria-checked={on}
              disabled={disabled}
              onClick={() => onToggle(choice.id)}
              className="flex min-h-14 w-full items-center justify-between gap-4 border-t border-white/7 py-2 text-left disabled:opacity-60"
            >
              <span className={cn(inactive && "opacity-60")}>
                <span className="block text-[15px] text-foreground">{choice.label}</span>
                <span className="text-[13px] text-muted-foreground">{inactive ?? choice.hint}</span>
              </span>
              <span className={cn("flex flex-none", inactive && "opacity-50")}>
                <SwitchTrack on={on} />
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function AlertSettingsPanel({ settings }: { settings: AlertSettings }) {
  const [result, setResult] = useState<SettingsResult | null>(null);
  const [pending, startTransition] = useTransition();
  // L'interrupteur bouge tout de suite ; la page relue après l'action confirme.
  const [values, setOptimistic] = useOptimistic(settings, (current, id: AlertSetting) => ({ ...current, [id]: !current[id] }));
  return (
    <div>
      <AlertSwitches
        values={values}
        disabled={pending}
        onToggle={(id) =>
          startTransition(async () => {
            setOptimistic(id);
            setResult(await updateAlertSettingAction(id, !values[id]));
          })
        }
      />
      <p
        role="status"
        className={cn("mt-2.5 min-h-5 text-[13px]", result?.tone === "error" ? "text-destructive-foreground" : "text-primary")}
      >
        {result?.message}
      </p>
    </div>
  );
}
