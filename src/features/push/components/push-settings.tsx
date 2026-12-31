"use client";

import { useEffect, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { deletePushSubscriptionAction, type PushResult, savePushSubscriptionAction, sendTestPushAction } from "../actions";
import { applicationServerKey, currentSubscription, registerServiceWorker, supportsPush } from "../register";

// La section « Alertes » de Réglages (étape 4.2) : activer les notifications sur cet
// appareil, s'envoyer un test, les couper. Chaque appareil s'abonne de son côté.

type State = "loading" | "install-first" | "unsupported" | "denied" | "off" | "on";

function isIos(): boolean {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

function toInput(subscription: PushSubscription) {
  const { endpoint, keys } = subscription.toJSON();
  return { endpoint, keys, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone };
}

async function detect(): Promise<State> {
  // Sur iPhone, Safari n'a les notifications que dans une appli installée (iOS 16.4 et plus).
  if (!supportsPush()) return isIos() ? "install-first" : "unsupported";
  if (Notification.permission === "denied") return "denied";
  const subscription = await currentSubscription();
  if (!subscription || Notification.permission !== "granted") return "off";
  // Le navigateur peut changer d'adresse sans prévenir : on renvoie la sienne au serveur.
  const saved = await savePushSubscriptionAction(toInput(subscription));
  return saved.tone === "ok" ? "on" : "off";
}

const TEXTS: Record<Exclude<State, "loading" | "off" | "on">, string> = {
  "install-first":
    "Sur iPhone et iPad, Safari n\u2019envoie les notifications qu\u2019à une appli installée : installe sonar (section Application), ouvre-le depuis l\u2019écran d\u2019accueil, puis reviens ici.",
  unsupported: "Ce navigateur ne reçoit pas de notifications. Chrome, Edge, Firefox et Safari les reçoivent.",
  denied:
    "Les notifications sont bloquées pour sonar. Autorise-les dans les réglages du site (le cadenas de la barre d\u2019adresse) ou, sur iPhone, dans Réglages > Notifications > sonar, puis recharge la page.",
};

export function PushSettings({ publicKey }: { publicKey: string }) {
  const [state, setState] = useState<State>("loading");
  const [result, setResult] = useState<PushResult | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let active = true;
    detect()
      .catch((): State => "off")
      .then((next) => {
        if (active) setState(next);
      });
    return () => {
      active = false;
    };
  }, []);

  function enable() {
    startTransition(async () => {
      try {
        // En premier, sans rien attendre avant : Safari exige que la demande suive le clic.
        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          setState(permission === "denied" ? "denied" : "off");
          return;
        }
        await registerServiceWorker();
        const registration = await navigator.serviceWorker.ready;
        // Un ancien abonnement, fait avec d'autres clés, empêcherait le nouveau.
        const previous = await registration.pushManager.getSubscription();
        if (previous) {
          await deletePushSubscriptionAction(previous.endpoint);
          await previous.unsubscribe();
        }
        const subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: applicationServerKey(publicKey),
        });
        const saved = await savePushSubscriptionAction(toInput(subscription));
        if (saved.tone === "error") await subscription.unsubscribe();
        setResult(saved);
        setState(saved.tone === "ok" ? "on" : "off");
      } catch (error) {
        setResult({
          tone: "error",
          message: `L\u2019abonnement n\u2019a pas abouti (${error instanceof Error ? error.message : String(error)}).`,
        });
      }
    });
  }

  function disable() {
    startTransition(async () => {
      const subscription = await currentSubscription();
      if (subscription) {
        setResult(await deletePushSubscriptionAction(subscription.endpoint));
        await subscription.unsubscribe();
      }
      setState("off");
    });
  }

  function test() {
    startTransition(async () => {
      const subscription = await currentSubscription();
      if (!subscription) {
        setState("off");
        return;
      }
      setResult(await sendTestPushAction(subscription.endpoint));
    });
  }

  return (
    <div>
      <p className="text-sm text-subtle">
        Une notification quand une faille ou une version majeure touche tes sujets, une seule par histoire. Rien entre 22 h et 8 h,
        sauf une faille critique.
      </p>
      <div className="mt-3.5 min-h-10">
        {state === "off" && (
          <Button type="button" disabled={pending} onClick={enable} className="h-10 px-3.5">
            Activer les notifications
          </Button>
        )}
        {state === "on" && (
          <div>
            <p className="flex items-center gap-2 text-sm text-foreground">
              <span className="size-2 rounded-full bg-primary shadow-[0_0_8px_var(--color-primary)]" aria-hidden="true" />
              Activées sur cet appareil
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2.5">
              <Button type="button" variant="outline" disabled={pending} onClick={test} className="h-10 px-3.5">
                Envoyer un test
              </Button>
              <Button type="button" variant="ghost" disabled={pending} onClick={disable} className="h-10 px-3.5">
                Couper
              </Button>
            </div>
          </div>
        )}
        {state !== "loading" && state !== "off" && state !== "on" && <p className="text-sm text-muted-foreground">{TEXTS[state]}</p>}
      </div>
      <p
        role="status"
        className={cn("mt-2.5 min-h-5 text-[13px]", result?.tone === "error" ? "text-destructive-foreground" : "text-primary")}
      >
        {result?.message}
      </p>
    </div>
  );
}
