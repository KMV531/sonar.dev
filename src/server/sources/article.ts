import { USER_AGENT } from "./http";
import { stripHtml } from "./text";

// Le texte d'un article, lu à la première ouverture d'une histoire pour en écrire le détail
// (étape 2.3). Il n'est jamais gardé : seul le détail écrit par l'IA l'est.

const TIMEOUT_MS = 8_000;
const MAX_BYTES = 1_500_000;
const MAX_REDIRECTS = 3;
/** En dessous, ce n'est pas un article (page vide, mur de connexion, appli JavaScript). */
const MIN_CHARS = 200;

/** Une adresse qu'on peut lire : http(s), et jamais une machine locale ou un réseau privé. */
export function isFetchableUrl(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    return false;
  }
  const ipv4 = host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    return !(a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168));
  }
  if (host.includes(":")) {
    return !(host === "::1" || host === "::" || /^f[cd]/.test(host) || /^fe[89ab]/.test(host) || host.startsWith("::ffff:"));
  }
  return true;
}

/** Le corps de l'article : <article>, sinon <main>, sinon <body>, sans menus ni pieds de page. */
export function extractArticleText(html: string, maxChars: number): string {
  const cleaned = html.replace(
    /<(script|style|noscript|svg|nav|header|footer|aside|form|iframe|template)\b[\s\S]*?<\/\1>/gi,
    " ",
  );
  const longest = (pattern: RegExp) =>
    [...cleaned.matchAll(pattern)].map((match) => match[0]).sort((a, b) => b.length - a.length)[0];
  const part =
    longest(/<article\b[\s\S]*?<\/article>/gi) ??
    longest(/<main\b[\s\S]*?<\/main>/gi) ??
    longest(/<body\b[\s\S]*?<\/body>/gi) ??
    cleaned;
  return stripHtml(part).slice(0, maxChars);
}

async function readCapped(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (size < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.byteLength;
  }
  await reader.cancel().catch(() => {});
  return new TextDecoder().decode(Buffer.concat(chunks).subarray(0, MAX_BYTES));
}

/**
 * Le texte d'un article, ou null s'il ne se lit pas : adresse refusée, erreur, délai, autre
 * chose que du HTML, ou presque rien dedans. Les redirections sont suivies à la main, pour
 * revérifier chaque adresse.
 */
export async function fetchArticleText(
  url: string,
  { maxChars, fetch: fetchFn = fetch }: { maxChars: number; fetch?: typeof fetch },
): Promise<string | null> {
  const deadline = AbortSignal.timeout(TIMEOUT_MS);
  let current = url;
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (!isFetchableUrl(current)) return null;
      const response = await fetchFn(current, {
        // L'original : certains sites traduisent selon l'adresse IP (vu chez Google : de l'indonésien).
        headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/xhtml+xml", "Accept-Language": "en,fr;q=0.8" },
        redirect: "manual",
        signal: deadline,
      });
      const location = response.headers.get("location");
      if (response.status >= 300 && response.status < 400 && location) {
        current = new URL(location, current).toString();
        continue;
      }
      if (!response.ok || !(response.headers.get("content-type") ?? "").includes("html")) return null;
      // La longueur minimale se juge sur tout le texte, avant de le couper.
      const text = extractArticleText(await readCapped(response), Number.POSITIVE_INFINITY);
      return text.length >= MIN_CHARS ? text.slice(0, maxChars) : null;
    }
    return null;
  } catch {
    return null;
  }
}
