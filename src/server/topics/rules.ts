// Les petites règles de tes sujets, en fonctions pures : nettoyer des alias, reconnaître le
// même sujet, vérifier qu'un dépôt ou un paquet porte son nom.

const MIN_TERM = 2;
const MAX_TERM = 40;

/** Minuscules, lettres et chiffres seulement : « Three.js » et « threejs » se valent. */
export function normalizeName(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

/**
 * Des alias ou des mots de contexte propres : espaces resserrés, de 2 à 40 caractères, sans
 * « | » (il sépare les termes d'une recherche HN), sans doublon exact. « Next.js » et
 * « next.js » restent deux alias : la casse compte dans les titres.
 */
export function cleanTerms(terms: string[], max: number): string[] {
  const kept: string[] = [];
  for (const raw of terms) {
    const term = raw.replace(/\s+/g, " ").trim();
    if (term.length < MIN_TERM || term.length > MAX_TERM || term.includes("|") || kept.includes(term)) continue;
    kept.push(term);
    if (kept.length === max) break;
  }
  return kept;
}

const isWordChar = (char: string | undefined) => !!char && /[\p{L}\p{N}]/u.test(char);

/**
 * Sans les alias qui en contiennent un autre en mot entier : un titre qui dit « LangChain
 * SDK » dit aussi « LangChain ». « DrizzleORM » reste : ce n'est pas « Drizzle » en entier.
 */
export function pruneRedundantAliases(aliases: string[]): string[] {
  return aliases.filter(
    (alias) =>
      !aliases.some((other) => {
        if (other === alias || other.length >= alias.length) return false;
        for (let at = alias.indexOf(other); at >= 0; at = alias.indexOf(other, at + 1)) {
          if (!isWordChar(alias[at - 1]) && !isWordChar(alias[at + other.length])) return true;
        }
        return false;
      }),
  );
}

/** « LangChain » pour « langchain », « Three.js » pour « three js » : le même sujet, autrement écrit. */
export function sameSubject(proposed: string, typed: string): boolean {
  const a = normalizeName(proposed);
  return a.length > 0 && a === normalizeName(typed);
}

/** Ce qui peut entourer le nom d'un paquet dans celui du sujet : « torch » et PyTorch, « three » et Three.js. */
const AFFIXES = new Set(["js", "py", "lib", "io"]);

/**
 * Un dépôt ou un paquet porte le nom du sujet, dans une de ses parties (séparées par « / »
 * ou « : ») : « honojs/hono » pour Hono, « drizzle-orm » pour Drizzle, « torch » pour
 * PyTorch, « @modelcontextprotocol/sdk » pour Model Context Protocol. Un nom court (« Go »,
 * « MCP ») doit y être un mot entier, pas un bout de « google ». « gpuweb/gpuweb » ne porte
 * pas le nom de WebGPU, ni « react » celui de Preact.
 */
export function relatesTo(candidate: string, names: string[]): boolean {
  const segments = candidate
    .toLowerCase()
    .split(/[/:]+/)
    .map((segment) => segment.split(/[^\p{L}\p{N}]+/u).filter(Boolean))
    .filter((words) => words.length > 0);
  return names.some((raw) => {
    const name = normalizeName(raw);
    if (name.length < 2) return false;
    return segments.some((words) => {
      if (name.length <= 3) return words.includes(name);
      const joined = words.join("");
      if (joined.includes(name)) return true;
      const at = name.indexOf(joined);
      return joined.length >= 3 && at >= 0 && AFFIXES.has(name.slice(0, at) + name.slice(at + joined.length));
    });
  });
}

/**
 * Ce qu'il faut garder, ajouter et retirer pour que tes sujets soient exactement ceux
 * choisis (le premier lancement). Un nom choisi correspond à un sujet suivi par son nom ou un
 * de ses alias, sans tenir compte de la casse ni de la ponctuation. `canonical` donne le nom
 * du catalogue (« postgres » → PostgreSQL).
 */
export function planTopicSet(
  current: { id: string; name: string; aliases: string[] }[],
  wanted: string[],
  canonical: (name: string) => string = (name) => name,
): { keep: string[]; add: string[]; remove: { id: string; name: string }[] } {
  const keep = new Set<string>();
  const add: string[] = [];
  for (const raw of wanted) {
    const name = canonical(raw.replace(/\s+/g, " ").trim());
    const key = normalizeName(name);
    if (!key) continue;
    const followed = current.find((topic) => [topic.name, ...topic.aliases].some((alias) => normalizeName(alias) === key));
    if (followed) keep.add(followed.id);
    else if (!add.some((other) => normalizeName(other) === key)) add.push(name);
  }
  return {
    keep: [...keep],
    add,
    remove: current.filter((topic) => !keep.has(topic.id)).map(({ id, name }) => ({ id, name })),
  };
}
