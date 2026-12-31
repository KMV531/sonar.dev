// @vitest-environment node
import { describe, expect, test, vi } from "vitest";
import { WebPushError } from "web-push";

import { isPrereleaseTitle } from "@/server/ranking/score";

import { deliver, vapidFrom } from "./push";
import {
  type AlertCandidate,
  type AlertSettings,
  alertTypeOf,
  canSendNow,
  isBigNews,
  isCritical,
  isQuietTime,
  localHour,
  MAX_SEPARATE_ALERTS,
  notificationsFor,
  planAlerts,
  testMessage,
} from "./rules";
import { isPushEndpoint, subscriptionInput } from "./subscription";

// 14 h à Paris, un mercredi.
const now = new Date("2026-12-30T13:00:00Z");
const ago = (hours: number) => new Date(now.getTime() - hours * 3_600_000);

const settings: AlertSettings = {
  alertVulnerability: true,
  alertMajorRelease: true,
  alertBigNews: false,
  quietHours: true,
  criticalAtNight: true,
  timeZone: "Europe/Paris",
  radars: ["WEB", "MOBILE", "AI"],
};

const nextjs = { id: "t-next", name: "Next.js" };
const laravel = { id: "t-laravel", name: "Laravel" };

function story(overrides: Partial<AlertCandidate> = {}): AlertCandidate {
  return {
    id: "s1",
    title: "Next.js : contournement du middleware",
    type: "VULNERABILITY",
    firstSeenAt: ago(1),
    card: null,
    radar: "WEB",
    importance: 2,
    novelty: "NEW",
    depth: "SOLID",
    sourcesCount: 1,
    topics: [nextjs],
    items: [{ excerpt: "Gravité haute. next (npm). Un en-tête permet de sauter le middleware.", sourceKind: "OFFICIAL", points: null }],
    ...overrides,
  };
}

describe("ce qui déclenche une alerte", () => {
  test("une faille ou une version majeure d'un de tes sujets, confirmée par une source officielle", () => {
    expect(alertTypeOf(story(), settings)).toBe("VULNERABILITY");
    expect(alertTypeOf(story({ type: "MAJOR_RELEASE", title: "Laravel v13.0.0", topics: [laravel] }), settings)).toBe("MAJOR_RELEASE");
  });

  test("ni une version mineure, ni une annonce, ni une histoire hors de tes sujets", () => {
    expect(alertTypeOf(story({ type: "RELEASE", title: "Next.js v16.2.0" }), settings)).toBeNull();
    expect(alertTypeOf(story({ type: "ANNOUNCEMENT" }), settings)).toBeNull();
    expect(alertTypeOf(story({ topics: [] }), settings)).toBeNull();
  });

  test("relevé en base le 31/12 : un article arXiv que l'IA a lu comme une faille, une discussion HN", () => {
    const arxiv = story({
      title: "Cross-Carrier Composition Attacks: A Novel Attack Surface in Pluggable MCP",
      topics: [{ id: "t-mcp", name: "MCP" }],
      items: [{ excerpt: "We present a new class of attacks…", sourceKind: "BLOG", points: null }],
    });
    expect(alertTypeOf(arxiv, settings)).toBeNull();
    expect(alertTypeOf(story({ items: [{ excerpt: null, sourceKind: "COMMUNITY", points: null }] }), settings)).toBeNull();
  });

  test("jamais pour une préversion, même notée « version majeure »", () => {
    const alpha = story({ type: "MAJOR_RELEASE", title: "Node.js 27.0.0-alpha.0.6.0 (Alpha)", topics: [{ id: "t-node", name: "Node.js" }] });
    expect(alertTypeOf(alpha, settings)).toBeNull();
  });

  test("tes réglages coupent chaque type", () => {
    expect(alertTypeOf(story(), { ...settings, alertVulnerability: false })).toBeNull();
    expect(alertTypeOf(story({ type: "MAJOR_RELEASE", title: "Laravel v13.0.0" }), { ...settings, alertMajorRelease: false })).toBeNull();
  });
});

describe("les préversions, d'après le titre de leur annonce", () => {
  test.each([
    "Node.js 27.0.0-alpha.0.6.0 (Alpha)",
    "PostgreSQL 19 Beta 1 Released!",
    "Python 3.15.0rc1",
    "React 20 RC",
    "Next.js 17 canary",
    "Laravel 13 release candidate",
  ])("%s", (title) => expect(isPrereleaseTitle(title)).toBe(true));

  test.each(["Laravel v13.0.0", "Alphabet ships Gemini 4.0", "Betamax 2.0", "Next.js 17"])("pas %s", (title) =>
    expect(isPrereleaseTitle(title)).toBe(false),
  );
});

describe("la gravité", () => {
  test("OSV écrit « Gravité critique », l'avis GitHub « Gravité critical », une vague « 1 de gravité critique »", () => {
    expect(isCritical([{ excerpt: "Gravité critique. next (npm). …", sourceKind: "OFFICIAL", points: null }])).toBe(true);
    expect(isCritical([{ excerpt: "Gravité critical. next. …", sourceKind: "OFFICIAL", points: null }])).toBe(true);
    expect(isCritical([{ excerpt: "next (npm), 1 de gravité critique, 2 de gravité haute. …", sourceKind: "OFFICIAL", points: null }])).toBe(true);
    expect(isCritical([{ excerpt: "Gravité haute. next (npm).", sourceKind: "OFFICIAL", points: null }, { excerpt: null, sourceKind: "COMMUNITY", points: null }])).toBe(false);
  });
});

describe("les heures calmes", () => {
  test("se comptent chez toi : 23 h à Paris, c'est 22 h à Greenwich et 17 h à New York", () => {
    const evening = new Date("2026-12-30T22:00:00Z");
    expect(localHour(evening, "Europe/Paris")).toBe(23);
    expect(localHour(evening, "America/New_York")).toBe(17);
    expect(localHour(evening, null)).toBe(22);
    expect(localHour(evening, "Pas/UnFuseau")).toBe(22);
    expect(isQuietTime(evening, "Europe/Paris")).toBe(true);
    expect(isQuietTime(evening, "America/New_York")).toBe(false);
  });

  test("de 22 h à 8 h : 7 h 59 est calme, 8 h ne l'est plus", () => {
    expect(isQuietTime(new Date("2026-12-30T06:59:00Z"), "Europe/Paris")).toBe(true);
    expect(isQuietTime(new Date("2026-12-30T07:00:00Z"), "Europe/Paris")).toBe(false);
    expect(isQuietTime(new Date("2026-12-30T20:59:00Z"), "Europe/Paris")).toBe(false);
    expect(isQuietTime(new Date("2026-12-30T21:00:00Z"), "Europe/Paris")).toBe(true);
  });

  test("la nuit, seule une faille critique passe, si tu l'as demandé", () => {
    const night = new Date("2026-12-30T02:00:00Z");
    expect(canSendNow({ type: "VULNERABILITY", critical: true }, settings, night)).toBe(true);
    expect(canSendNow({ type: "VULNERABILITY", critical: false }, settings, night)).toBe(false);
    expect(canSendNow({ type: "MAJOR_RELEASE", critical: false }, settings, night)).toBe(false);
    expect(canSendNow({ type: "VULNERABILITY", critical: true }, { ...settings, criticalAtNight: false }, night)).toBe(false);
    expect(canSendNow({ type: "MAJOR_RELEASE", critical: false }, { ...settings, quietHours: false }, night)).toBe(true);
  });
});

describe("le plan d'un passage", () => {
  test("le message : le type et tes sujets, puis la carte en français, ou le titre de la source", () => {
    const card = { passe: "Un en-tête HTTP permettait de sauter le middleware de Next.js.", pourquoi: "…", contexte: null };
    const [withCard] = planAlerts([story({ card, items: [{ excerpt: "Gravité critique.", sourceKind: "OFFICIAL", points: null }] })], settings, now).send;
    expect(withCard.message).toEqual({
      title: "Faille critique · Next.js",
      body: card.passe,
      url: "/histoires/s1",
      tag: "s1",
      urgent: true,
    });
    const [release] = planAlerts([story({ type: "MAJOR_RELEASE", title: "Laravel v13.0.0", topics: [laravel, nextjs] })], settings, now).send;
    expect(release.message).toMatchObject({ title: "Version majeure · Laravel, Next.js", body: "Laravel v13.0.0", urgent: false });
  });

  test("après 24 h, c'est le brief, plus une alerte", () => {
    expect(planAlerts([story({ firstSeenAt: ago(25) })], settings, now).send).toEqual([]);
  });

  test("la nuit, l'alerte attend 8 h : elle reste candidate, rien n'est noté", () => {
    const night = new Date("2026-12-30T02:00:00Z");
    const plan = planAlerts([story({ firstSeenAt: new Date("2026-12-30T01:00:00Z") })], settings, night);
    expect(plan).toMatchObject({ send: [], waiting: 1 });
    const morning = planAlerts([story({ firstSeenAt: new Date("2026-12-30T01:00:00Z") })], settings, new Date("2026-12-30T07:30:00Z"));
    expect(morning.send).toHaveLength(1);
  });

  test("une version majeure n'est annoncée qu'une fois : son dépôt, puis son blog", () => {
    const repo = story({ id: "repo", type: "MAJOR_RELEASE", title: "Laravel v13.0.0", topics: [laravel], firstSeenAt: ago(3) });
    const blog = story({ id: "blog", type: "MAJOR_RELEASE", title: "Laravel 13 is now released", topics: [laravel], firstSeenAt: ago(2) });
    const same = planAlerts([blog, repo], settings, now);
    expect(same.send.map((alert) => alert.storyId)).toEqual(["repo"]);
    expect(same.repeats).toBe(1);
    // Au passage suivant, l'alerte du dépôt est en base.
    const later = planAlerts([blog], settings, now, [{ type: "MAJOR_RELEASE", topicIds: [laravel.id] }]);
    expect(later).toMatchObject({ send: [], repeats: 1 });
    // Deux failles du même sujet sont deux alertes.
    expect(planAlerts([story({ id: "a" }), story({ id: "b" })], settings, now).send).toHaveLength(2);
  });

  test(`au-delà de ${MAX_SEPARATE_ALERTS}, une seule notification les regroupe et ouvre le brief`, () => {
    const three = planAlerts([1, 2, 3].map((n) => story({ id: `s${n}` })), settings, now).send;
    expect(notificationsFor(three, now)).toHaveLength(3);
    const five = planAlerts([1, 2, 3, 4, 5].map((n) => story({ id: `s${n}`, firstSeenAt: ago(n) })), settings, now).send;
    const [grouped, ...rest] = notificationsFor(five, now);
    expect(rest).toEqual([]);
    expect(grouped).toMatchObject({ title: "5 alertes sur tes sujets", url: "/", tag: `alertes-${now.getTime()}`, urgent: false });
    expect(grouped.body.length).toBeLessThanOrEqual(180);
  });

  test("le regroupement et le test ont une étiquette neuve : ils sonnent même si le précédent est encore affiché", () => {
    const later = new Date(now.getTime() + 60_000);
    const five = planAlerts([1, 2, 3, 4, 5].map((n) => story({ id: `s${n}` })), settings, now).send;
    expect(notificationsFor(five, now)[0].tag).not.toBe(notificationsFor(five, later)[0].tag);
    expect(testMessage(now).tag).not.toBe(testMessage(later).tag);
    // L'en-tête Topic du push n'accepte que 32 caractères.
    expect(notificationsFor(five, now)[0].tag.length).toBeLessThanOrEqual(32);
    expect(testMessage(now).tag.length).toBeLessThanOrEqual(32);
  });
});

describe("les grosses annonces (étape 4.3)", () => {
  // Relevés en base le 31/12 : les trois histoires de 14 jours qui passent la règle.
  const marlin = story({
    id: "marlin",
    title: "Marlin-4B, 2.6 GB model beating Mistral 24B and Gemma 12B",
    type: "NEW_MODEL",
    radar: "AI",
    importance: 3,
    topics: [],
    items: [{ excerpt: null, sourceKind: "COMMUNITY", points: 599 }],
  });
  const android = story({
    id: "android",
    title: "Securing Android's network connections for the quantum era",
    type: "ANNOUNCEMENT",
    radar: "MOBILE",
    importance: 3,
    sourcesCount: 2,
    topics: [],
    items: [
      { excerpt: null, sourceKind: "OFFICIAL", points: null },
      { excerpt: null, sourceKind: "COMMUNITY", points: 1 },
    ],
  });
  const on = { ...settings, alertBigNews: true };

  test("notée 3, nouvelle, un type d'annonce, et reprise ailleurs : deux sources ou 300 points", () => {
    expect(isBigNews(marlin, on.radars)).toBe(true);
    expect(isBigNews(android, on.radars)).toBe(true);
    expect(alertTypeOf(marlin, on)).toBe("BIG_NEWS");
  });

  test("pas sans écho, pas une redite, pas du marketing, pas une note 2, pas une faille", () => {
    const quiet = { ...marlin, items: [{ excerpt: null, sourceKind: "COMMUNITY" as const, points: 153 }] };
    expect(isBigNews(quiet, on.radars)).toBe(false);
    expect(isBigNews({ ...marlin, novelty: "REPEAT" }, on.radars)).toBe(false);
    expect(isBigNews({ ...marlin, depth: "MARKETING" }, on.radars)).toBe(false);
    expect(isBigNews({ ...marlin, importance: 2 }, on.radars)).toBe(false);
    expect(isBigNews({ ...marlin, type: "VULNERABILITY" }, on.radars)).toBe(false);
    expect(isBigNews({ ...marlin, type: "TUTORIAL" }, on.radars)).toBe(false);
    expect(isBigNews({ ...marlin, type: "MAJOR_RELEASE", title: "Gemini 5.0 beta" }, on.radars)).toBe(false);
  });

  test("seulement de tes radars, et seulement si tu l'as activée", () => {
    expect(isBigNews(marlin, ["WEB", "MOBILE"])).toBe(false);
    expect(alertTypeOf(marlin, settings)).toBeNull();
  });

  test("une faille de tes sujets reste une faille ; une majeure de tes sujets sans réglage devient une grosse annonce si elle en est une", () => {
    expect(alertTypeOf(story({ importance: 3 }), on)).toBe("VULNERABILITY");
    const laravel13 = story({
      type: "MAJOR_RELEASE",
      title: "Laravel 13 is out",
      importance: 3,
      sourcesCount: 3,
      topics: [laravel],
    });
    expect(alertTypeOf(laravel13, on)).toBe("MAJOR_RELEASE");
    expect(alertTypeOf(laravel13, { ...on, alertMajorRelease: false })).toBe("BIG_NEWS");
  });

  test("le message dit le radar ; la nuit, une grosse annonce attend 8 h ; un regroupement mixte ne parle pas que de tes sujets", () => {
    const [alert] = planAlerts([marlin], on, now).send;
    expect(alert.message).toMatchObject({ title: "Grosse annonce · IA", url: "/histoires/marlin", urgent: false });
    expect(planAlerts([marlin], on, new Date("2026-12-30T02:00:00Z"))).toMatchObject({ send: [], waiting: 1 });
    const mixed = planAlerts([marlin, android, story({ id: "a" }), story({ id: "b" })], on, now).send;
    expect(notificationsFor(mixed, now)[0].title).toBe("4 alertes");
  });
});

describe("les abonnements", () => {
  test("seulement les services de push des navigateurs, en https", () => {
    expect(isPushEndpoint("https://fcm.googleapis.com/fcm/send/abc:def")).toBe(true);
    expect(isPushEndpoint("https://web.push.apple.com/QGx1c2VyLWlk")).toBe(true);
    expect(isPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/gAAAA")).toBe(true);
    expect(isPushEndpoint("https://wns2-par02p.notify.windows.com/w/?token=BQYAAA")).toBe(true);
    expect(isPushEndpoint("http://fcm.googleapis.com/fcm/send/abc")).toBe(false);
    expect(isPushEndpoint("https://fcm.googleapis.com.evil.example/x")).toBe(false);
    expect(isPushEndpoint("https://notpush.apple.com.evil.example/x")).toBe(false);
    expect(isPushEndpoint("https://169.254.169.254/latest/meta-data")).toBe(false);
    expect(isPushEndpoint("https://fcm.googleapis.com:8443/x")).toBe(false);
    expect(isPushEndpoint("pas une adresse")).toBe(false);
  });

  test("l'abonnement tel que le navigateur le donne, avec ton fuseau", () => {
    const input = {
      endpoint: "https://fcm.googleapis.com/fcm/send/abc",
      keys: { p256dh: `B${"x".repeat(86)}`, auth: "y".repeat(22) },
      timeZone: "Europe/Paris",
    };
    expect(subscriptionInput.safeParse(input).success).toBe(true);
    expect(subscriptionInput.safeParse({ ...input, timeZone: "Mars/Olympus" }).success).toBe(false);
    expect(subscriptionInput.safeParse({ ...input, keys: { ...input.keys, auth: "" } }).success).toBe(false);
  });
});

describe("l'envoi", () => {
  const device = { endpoint: "https://fcm.googleapis.com/fcm/send/abc", p256dh: "p", auth: "a" };
  const vapid = vapidFrom({ BETTER_AUTH_URL: "https://sonar.example", VAPID_PUBLIC_KEY: "pub", VAPID_PRIVATE_KEY: "priv" });
  const message = { title: "Faille · Next.js", body: "…", url: "/histoires/s1", tag: "cm5abc123def456ghi789jkl0", urgent: true };

  test("le sujet VAPID est l'adresse de sonar, en https même en local", () => {
    expect(vapid.subject).toBe("https://sonar.example");
    expect(vapidFrom({ BETTER_AUTH_URL: "http://localhost:3000", VAPID_PUBLIC_KEY: "", VAPID_PRIVATE_KEY: "" }).subject).toBe(
      "https://localhost:3000",
    );
  });

  test("un message urgent, gardé 24 h, qui remplace celui de la même histoire", async () => {
    const send = vi.fn().mockResolvedValue({ statusCode: 201, body: "", headers: {} });
    expect(await deliver(device, message, vapid, { send })).toEqual({ status: "sent" });
    const [subscription, payload, options] = send.mock.calls[0];
    expect(subscription).toEqual({ endpoint: device.endpoint, keys: { p256dh: "p", auth: "a" } });
    expect(JSON.parse(payload)).toEqual({ title: message.title, body: message.body, url: message.url, tag: message.tag });
    expect(options).toMatchObject({ vapidDetails: vapid, TTL: 86_400, urgency: "high", topic: message.tag });
  });

  test("404 ou 410 : l'appareil n'existe plus ; le reste se réessaie", async () => {
    const gone = vi.fn().mockRejectedValue(new WebPushError("Received unexpected response code", 410, {}, "", device.endpoint));
    expect(await deliver(device, message, vapid, { send: gone })).toEqual({ status: "gone" });
    const down = vi.fn().mockRejectedValue(new WebPushError("Received unexpected response code", 503, {}, "Service Unavailable", device.endpoint));
    expect(await deliver(device, message, vapid, { send: down })).toEqual({ status: "failed", error: "503 Service Unavailable" });
    const offline = vi.fn().mockRejectedValue(new Error("Socket timeout"));
    expect(await deliver(device, message, vapid, { send: offline })).toEqual({ status: "failed", error: "Socket timeout" });
  });
});
