// Deux articles qui pointent vers la même page doivent donner la même URL.

const TRACKING_PARAM = /^(utm_.+|fbclid|gclid|dclid|mc_cid|mc_eid|igshid|_hsenc|_hsmi|mkt_tok|ref|ref_src|ref_url)$/i;

/**
 * L'URL nettoyée, celle qu'on enregistre : hôte en minuscules, sans paramètres de suivi
 * (utm_…), sans ancre, sans « / » final. Le protocole et le « www » restent : certains
 * sites ne répondent que sur l'un ou l'autre. Null si ce n'est pas une adresse http(s).
 * `keepHash` garde l'ancre : certains flux (php.net) ne distinguent leurs articles que par elle.
 */
export function canonicalUrl(raw: string, base?: string, keepHash = false): string | null {
  let url: URL;
  try {
    url = new URL(raw.trim(), base);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;

  if (!keepHash) url.hash = "";
  for (const key of [...url.searchParams.keys()]) {
    if (TRACKING_PARAM.test(key)) url.searchParams.delete(key);
  }
  url.searchParams.sort();
  if (url.pathname.length > 1 && url.pathname.endsWith("/")) {
    url.pathname = url.pathname.replace(/\/+$/, "");
  }
  return url.toString();
}

/**
 * La clé de comparaison, pour le regroupement : même page malgré http/https ou « www ».
 * Ex. « https://www.php.net/x?a=1 » et « http://php.net/x?a=1 » donnent « php.net/x?a=1 ».
 */
export function urlKey(canonical: string): string {
  const url = new URL(canonical);
  return `${url.hostname.replace(/^www\./, "")}${url.pathname === "/" ? "" : url.pathname}${url.search}`;
}
