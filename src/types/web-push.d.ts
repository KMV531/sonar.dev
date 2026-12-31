// web-push 4 n'a pas ses types, et @types/web-push décrit la version 3. Seul ce que sonar
// utilise est décrit ici, d'après node_modules/web-push/src (web-push-lib.js, vapid-helper.js).
declare module "web-push" {
  export type PushSubscription = {
    endpoint: string;
    keys: { p256dh: string; auth: string };
  };

  export type SendOptions = {
    vapidDetails: { subject: string; publicKey: string; privateKey: string };
    /** Combien de secondes le service de push garde le message si l'appareil est éteint. */
    TTL?: number;
    urgency?: "very-low" | "low" | "normal" | "high";
    /** Un message en attente avec le même sujet remplace le précédent (32 caractères base64url). */
    topic?: string;
    /** En millisecondes. */
    timeout?: number;
  };

  export type SendResult = { statusCode: number; body: string; headers: Record<string, string> };

  export function sendNotification(subscription: PushSubscription, payload: string, options: SendOptions): Promise<SendResult>;

  export function generateVAPIDKeys(): { publicKey: string; privateKey: string };

  export class WebPushError extends Error {
    constructor(message: string, statusCode: number, headers: Record<string, string>, body: string, endpoint: string);
    statusCode: number;
    headers: Record<string, string>;
    body: string;
    endpoint: string;
  }
}
