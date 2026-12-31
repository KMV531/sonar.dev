// L'inscription du service worker. Next ne compile le fichier que s'il le voit écrit ainsi,
// new URL(…, import.meta.url) passé à navigator.serviceWorker.register (guide PWA de
// Next 16). Il le sert sous un nom fixe, /_next/static/service-worker/sw.js : le
// navigateur y cherche lui-même les nouvelles versions.

export function registerServiceWorker(): Promise<ServiceWorkerRegistration> {
  return navigator.serviceWorker.register(new URL("./service-worker.js", import.meta.url), {
    scope: "/",
    // Le navigateur revérifie le fichier à chaque visite, sans passer par son cache HTTP.
    updateViaCache: "none",
  });
}

export function supportsPush(): boolean {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

/** L'abonnement de cet appareil, s'il en a un. */
export async function currentSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration("/");
  return (await registration?.pushManager.getSubscription()) ?? null;
}

/** La clé publique VAPID (base64url) dans le format qu'attend pushManager.subscribe. */
export function applicationServerKey(publicKey: string): Uint8Array<ArrayBuffer> {
  const base64 = (publicKey + "=".repeat((4 - (publicKey.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}
