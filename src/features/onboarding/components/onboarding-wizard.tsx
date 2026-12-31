"use client";

import { CheckIcon } from "lucide-react";
import Link from "next/link";
import { useId, useState, useSyncExternalStore, useTransition } from "react";

import { SonarLogo } from "@/components/sonar-logo";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { enablePush, type EnableOutcome, pushSupport } from "@/features/push/device";
import { AlertSwitches } from "@/features/settings/components/alert-settings";
import { type AlertSettings, alertSummary, anyAlertOn, RADAR_CHOICES, SIZE_CHOICES } from "@/features/settings/view";
import type { BriefSize, Radar } from "@/generated/prisma/enums";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";

import { completeOnboardingAction } from "../actions";
import { ONBOARDING_GROUPS, type OnboardingResult } from "../view";

// Le premier lancement, comme la maquette : radars, sujets, taille du brief, alertes, puis
// « C'est prêt ». Rien n'est enregistré avant la fin. La dernière étape peut aussi activer
// les notifications de cet appareil.

type Initial = { radars: Radar[]; topics: string[]; briefSize: BriefSize; alerts: AlertSettings };

const STEPS = 4;
const READY = STEPS + 1;

/** La prise en charge des notifications ne change pas pendant la page : rien à écouter. */
const noChange = () => () => {};
const permissionDenied = () => typeof Notification !== "undefined" && Notification.permission === "denied";

const PUSH_NOTES = {
  "install-first": "Sur iPhone, installe d\u2019abord sonar sur l\u2019écran d\u2019accueil : tu activeras les notifications depuis Réglages.",
  unsupported: "Ce navigateur ne reçoit pas de notifications : tes réglages serviront sur tes autres appareils.",
  denied: "Les notifications sont bloquées pour sonar dans ce navigateur : autorise-les, puis active-les depuis Réglages.",
  supported: "Les notifications s\u2019activent appareil par appareil : celui-ci d\u2019abord, les autres depuis Réglages.",
} as const;

const pill = "inline-flex min-h-9.5 items-center rounded-full border px-3.5 text-sm font-medium";
const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export function OnboardingWizard({ initial, catalogNames, publicKey }: { initial: Initial; catalogNames: string[]; publicKey: string }) {
  const [step, setStep] = useState(1);
  const [radars, setRadars] = useState<Radar[]>(initial.radars);
  const [topics, setTopics] = useState<string[]>(initial.topics);
  const [size, setSize] = useState<BriefSize>(initial.briefSize);
  const [alerts, setAlerts] = useState<AlertSettings>(initial.alerts);
  const [draft, setDraft] = useState("");
  const [result, setResult] = useState<OnboardingResult | null>(null);
  const [push, setPush] = useState<EnableOutcome | null>(null);
  const support = useSyncExternalStore(noChange, pushSupport, () => null);
  const denied = useSyncExternalStore(noChange, permissionDenied, () => false);
  const [pending, startTransition] = useTransition();
  const inputId = useId();

  const suggested = ONBOARDING_GROUPS.flatMap((group) => group.names);
  // Tes sujets hors des suggestions (ajoutés dans Réglages, ou tapés ici).
  const custom = topics.filter((name) => !suggested.some((other) => sameName(other, name)));
  const groups = [...ONBOARDING_GROUPS, ...(custom.length > 0 ? [{ label: "Ajoutés par toi", names: custom }] : [])];
  const toggleTopic = (name: string) =>
    setTopics((list) => (list.some((other) => sameName(other, name)) ? list.filter((other) => !sameName(other, name)) : [...list, name]));
  const addDraft = () => {
    const typed = draft.replace(/\s+/g, " ").trim().slice(0, 60);
    if (typed.length < 2) return;
    const known = catalogNames.find((name) => sameName(name, typed)) ?? typed;
    if (!topics.some((other) => sameName(other, known))) setTopics((list) => [...list, known]);
    setDraft("");
  };

  // Les notifications d'abord, directement depuis le clic : Safari l'exige.
  const finish = (withPush: boolean) =>
    startTransition(async () => {
      if (withPush) setPush(await enablePush(publicKey));
      const outcome = await completeOnboardingAction({ radars, topics, briefSize: size, alerts }).catch(
        (): OnboardingResult => ({ tone: "error", message: "Ça n\u2019a pas marché : réessaie dans un instant." }),
      );
      setResult(outcome);
      if (outcome.tone === "ok") setStep(READY);
    });

  const canContinue = step !== 1 || radars.length > 0;
  const canAskPush = support === "supported" && !denied && anyAlertOn(alerts);
  const pushNote = support === null ? null : PUSH_NOTES[support === "supported" && denied ? "denied" : support];
  const pushLine =
    push === null
      ? anyAlertOn(alerts)
        ? "Notifications à activer depuis Réglages, sur chaque appareil"
        : null
      : push.state === "on"
        ? "Notifications activées sur cet appareil"
        : (push.result?.message ?? "Notifications pas activées : tu pourras le faire depuis Réglages");

  return (
    <div className="mx-auto w-full max-w-190">
      <div className="mb-5.5 flex items-center justify-between gap-3">
        <SonarLogo />
        <span className="text-[13px] text-muted-foreground">{step < READY ? `Étape ${step} sur ${STEPS}` : "C\u2019est prêt"}</span>
      </div>

      <div className="glass rounded-[20px] border p-6 sm:p-8">
        {step === 1 && (
          <>
            <h1 className="font-heading text-[32px] leading-[1.15] font-bold tracking-[-0.02em] text-heading">Qu&apos;est-ce que tu veux suivre ?</h1>
            <p className="mt-2.5 mb-5.5 max-w-[60ch] text-base text-subtle">
              Trois radars, actifs tout de suite. sonar te montre ce qui compte, y compris ce que tu n&apos;aurais jamais pensé à chercher.
            </p>
            <div className="flex flex-wrap gap-3">
              {RADAR_CHOICES.map((choice) => {
                const on = radars.includes(choice.id);
                return (
                  <button
                    key={choice.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setRadars((list) => (on ? list.filter((id) => id !== choice.id) : [...list, choice.id]))}
                    className={cn(
                      "flex flex-[1_1_200px] flex-col justify-start rounded-[14px] border bg-white/3 p-4 text-left hover:bg-white/6",
                      on ? "border-primary" : "border-white/12",
                    )}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 font-heading text-lg font-semibold text-heading">
                        <span className={cn("size-2.25 rounded-full", choice.dot)} aria-hidden="true" />
                        {choice.label}
                      </span>
                      <span className={cn("text-[13px]", on ? "text-primary" : "text-muted-foreground")}>{on ? "Suivi" : "Pas suivi"}</span>
                    </span>
                    <span className="mt-2 block text-sm leading-snug text-subtle">{choice.description}</span>
                  </button>
                );
              })}
            </div>
            {radars.length === 0 && <p className="mt-3 text-[13px] text-destructive-foreground">Garde au moins un radar.</p>}
          </>
        )}

        {step === 2 && (
          <>
            <h1 className="font-heading text-[32px] leading-[1.15] font-bold tracking-[-0.02em] text-heading">Tes sujets</h1>
            <p className="mt-2.5 mb-5 max-w-[62ch] text-base text-subtle">
              Les technos, stacks ou thèmes que tu veux suivre de près. Ce qui les touche remonte en haut. Tout le reste reste dans ton brief :
              c&apos;est ta culture générale.
            </p>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                addDraft();
              }}
              className="flex flex-wrap gap-2"
            >
              <Label htmlFor={inputId} className="sr-only">
                Ajouter un sujet
              </Label>
              <Input
                id={inputId}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                maxLength={60}
                autoComplete="off"
                placeholder="Un autre sujet : Hono, WebGPU, Supabase…"
                className="h-11 min-w-0 flex-[1_1_240px] text-[15px]"
              />
              <Button type="submit" variant="outline" className="h-11 px-4">
                Ajouter
              </Button>
            </form>
            {groups.map((group) => (
              <div key={group.label}>
                <h2 className="mt-4.5 mb-2 text-[13px] font-normal text-muted-foreground">{group.label}</h2>
                <div className="flex flex-wrap gap-2">
                  {group.names.map((name) => {
                    const on = topics.some((other) => sameName(other, name));
                    return (
                      <button
                        key={name}
                        type="button"
                        aria-pressed={on}
                        onClick={() => toggleTopic(name)}
                        className={cn(pill, on ? "border-primary/55 bg-primary/10 text-primary" : "border-input text-subtle hover:text-white")}
                      >
                        {name}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            <p className="mt-5 text-sm text-subtle">
              {topics.length === 0 ? "Aucun sujet : tout ton brief sera de la culture générale." : `${plural(topics.length, "sujet choisi", "sujets choisis")}.`}{" "}
              Un sujet hors du catalogue sera préparé par l&apos;IA à la fin. Tu pourras en ajouter à tout moment, depuis Réglages.
            </p>
          </>
        )}

        {step === 3 && (
          <>
            <h1 className="font-heading text-[32px] leading-[1.15] font-bold tracking-[-0.02em] text-heading">Ton brief</h1>
            <p className="mt-2.5 mb-5 max-w-[60ch] text-base text-subtle">
              Combien d&apos;histoires par jour, au maximum. Tes sujets passent d&apos;abord, puis au moins deux par radar.
            </p>
            <div role="radiogroup" aria-label="Taille du brief" className="flex flex-wrap gap-2.5">
              {SIZE_CHOICES.map((choice) => {
                const on = choice.id === size;
                return (
                  <button
                    key={choice.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setSize(choice.id)}
                    className={cn("flex-[1_1_160px] rounded-[14px] border p-4 text-left", on ? "border-primary" : "border-white/12 hover:bg-white/4")}
                  >
                    <span className={cn("block font-heading text-lg font-semibold", on ? "text-primary" : "text-heading")}>{choice.label}</span>
                    <span className="text-sm text-muted-foreground">{choice.hint}</span>
                  </button>
                );
              })}
            </div>
            <p className="mt-4 text-sm text-subtle">Résumés en français, quelle que soit la langue de la source.</p>
          </>
        )}

        {step === 4 && (
          <>
            <h1 className="font-heading text-[32px] leading-[1.15] font-bold tracking-[-0.02em] text-heading">Quand te déranger ?</h1>
            <p className="mt-2.5 mb-4.5 max-w-[60ch] text-base text-subtle">Le reste du temps, sonar attend que tu ouvres ton brief.</p>
            <AlertSwitches values={alerts} disabled={pending} onToggle={(id) => setAlerts((current) => ({ ...current, [id]: !current[id] }))} />
            {pushNote && anyAlertOn(alerts) && <p className="mt-4 text-sm text-subtle">{pushNote}</p>}
          </>
        )}

        {step === READY && result?.tone === "ok" && (
          <>
            <h1 className="font-heading text-[32px] leading-[1.15] font-bold tracking-[-0.02em] text-heading">Ton brief est prêt</h1>
            <ul className="mt-5 flex flex-col gap-3">
              {[
                `Radars suivis : ${result.radars.join(", ")}`,
                result.topics.length > 0 ? `${plural(result.topics.length, "sujet", "sujets")} : ${result.topics.join(", ")}` : "Aucun sujet pour l\u2019instant",
                ...(result.dedicatedSources > 0
                  ? [
                      `${plural(result.dedicatedSources, "source dédiée", "sources dédiées")} à tes sujets : leurs 7 derniers jours arrivent au prochain passage de la collecte, dans la demi-heure`,
                    ]
                  : []),
                ...result.notes,
                alertSummary(alerts),
                ...(pushLine ? [pushLine] : []),
              ].map((line) => (
                <li key={line} className="flex items-start gap-3 text-[15px]">
                  <span className="mt-0.5 inline-flex size-6 flex-none items-center justify-center rounded-full bg-primary/18 text-primary">
                    <CheckIcon className="size-3.5" aria-hidden="true" />
                  </span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
            <div className="mt-5.5 rounded-[14px] border border-primary/30 bg-primary/9 px-4.5 py-4">
              <p className="font-heading text-2xl leading-tight font-bold text-heading">
                {result.brief.total === 0 ? "Rien de neuf pour l\u2019instant" : `${plural(result.brief.total, "chose")} à savoir aujourd\u2019hui`}
              </p>
              <p className="mt-1 text-subtle">
                {result.brief.topics > 0
                  ? `Dont ${plural(result.brief.topics, "qui touche", "qui touchent")} tes sujets.`
                  : "Ce qui touche tes sujets remontera en tête dès qu\u2019il arrive."}
              </p>
            </div>
          </>
        )}

        {result?.tone === "error" && (
          <p role="alert" className="mt-4 text-sm text-destructive-foreground">
            {result.message}
          </p>
        )}

        <div className="mt-7 flex flex-wrap items-center gap-3">
          {step > 1 && step < READY && (
            <Button type="button" variant="outline" className="h-11 px-4.5" disabled={pending} onClick={() => setStep(step - 1)}>
              Retour
            </Button>
          )}
          <span className="flex-auto" />
          {step < STEPS && (
            <Button type="button" className="h-11 px-4.5" disabled={!canContinue} onClick={() => setStep(step + 1)}>
              Continuer
            </Button>
          )}
          {step === STEPS && canAskPush && (
            <Button type="button" variant="outline" className="h-11 px-4.5" disabled={pending} onClick={() => finish(false)}>
              Plus tard
            </Button>
          )}
          {step === STEPS && (
            <Button type="button" className="h-11 px-4.5" disabled={pending} onClick={() => finish(canAskPush)}>
              {pending ? "Préparation…" : canAskPush ? "Activer les notifications" : "Préparer mon brief"}
            </Button>
          )}
          {step === READY && (
            <Link href="/" className={cn(buttonVariants(), "h-11 px-4.5 text-primary-foreground hover:text-primary-foreground")}>
              Voir mon brief
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
