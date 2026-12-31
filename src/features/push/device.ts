import { deletePushSubscriptionAction, type PushResult, savePushSubscriptionAction } from "./actions";
import { applicationServerKey, currentSubscription, registerServiceWorker, supportsPush } from "./register";

// Les notifications de cet appareil, côté navigateur : partagées par Réglages et par la
// dernière étape de /bienvenue.

export type PushSupport = "supported" | "install-first" | "unsupported";

function isIos(): boolean {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

/** Sur iPhone, Safari n'a les notifications que dans une appli installée (iOS 16.4 et plus). */
export function pushSupport(): PushSupport {
  if (supportsPush()) return "supported";
  return isIos() ? "install-first" : "unsupported";
}

export function toInput(subscription: PushSubscription) {
  const { endpoint, keys } = subscription.toJSON();
  return { endpoint, keys, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone };
}

/** Abonné et connu du serveur. Le navigateur peut changer d'adresse : on renvoie la sienne. */
export async function isSubscribed(): Promise<boolean> {
  const subscription = await currentSubscription();
  if (!subscription || Notification.permission !== "granted") return false;
  return (await savePushSubscriptionAction(toInput(subscription))).tone === "ok";
}

export type EnableOutcome = { state: "on" | "off" | "denied"; result: PushResult | null };

/**
 * À appeler directement depuis un clic, sans rien attendre avant : Safari exige que la
 * demande d'autorisation suive le geste.
 */
export async function enablePush(publicKey: string): Promise<EnableOutcome> {
  try {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") return { state: permission === "denied" ? "denied" : "off", result: null };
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
    return { state: saved.tone === "ok" ? "on" : "off", result: saved };
  } catch (error) {
    return {
      state: "off",
      result: { tone: "error", message: `L\u2019abonnement n\u2019a pas abouti (${error instanceof Error ? error.message : String(error)}).` },
    };
  }
}
