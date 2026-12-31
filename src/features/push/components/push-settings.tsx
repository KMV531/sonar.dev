"use client";

import { useEffect, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { deletePushSubscriptionAction, type PushResult, sendTestPushAction } from "../actions";
import { enablePush, isSubscribed, pushSupport } from "../device";
import { currentSubscription } from "../register";

// L'appareil, dans la section « Alertes » de Réglages : activer les notifications ici,
// s'envoyer un test, les couper. Chaque appareil s'abonne de son côté ; les interrupteurs
// au-dessus valent pour tous.

type State = "loading" | "install-first" | "unsupported" | "denied" | "off" | "on";

async function detect(): Promise<State> {
  const support = pushSupport();
  if (support !== "supported") return support;
  if (Notification.permission === "denied") return "denied";
  return (await isSubscribed()) ? "on" : "off";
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
      const outcome = await enablePush(publicKey);
      setState(outcome.state);
      setResult(outcome.result);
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
      <h3 className="text-[13px] font-normal text-muted-foreground">Sur cet appareil</h3>
      <div className="mt-2.5 min-h-10">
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
