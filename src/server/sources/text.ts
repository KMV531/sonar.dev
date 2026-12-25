// Nettoyage des titres et des extraits : sans HTML, sans Markdown, d'une longueur raisonnable.

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  hellip: "…",
  mdash: "—",
  ndash: "–",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  laquo: "«",
  raquo: "»",
  eacute: "é",
  egrave: "è",
  agrave: "à",
  ccedil: "ç",
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
    if (entity[0] === "#") {
      const code =
        entity[1] === "x" || entity[1] === "X"
          ? Number.parseInt(entity.slice(2), 16)
          : Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? match;
  });
}

function collapse(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

export function stripHtml(html: string): string {
  const withoutBlocks = html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ");
  return collapse(decodeEntities(withoutBlocks.replace(/<[^>]*>/g, " ")));
}

/** Le Markdown courant des notes de version : titres, liens, gras, code, puces. */
export function stripMarkdown(markdown: string): string {
  return collapse(
    markdown
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/^\s{0,3}#{1,6}\s+/gm, "")
      .replace(/^\s*[-*+]\s+/gm, "")
      .replace(/(\*\*|__|`)/g, ""),
  );
}

export function cleanTitle(title: string): string {
  return stripHtml(title);
}

/** Un extrait court : coupé à la fin d'un mot, avec « … » s'il a été raccourci. */
export function toExcerpt(text: string, max = 280): string | null {
  const clean = collapse(text);
  if (!clean) return null;
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[\s,;:.]+$/, "")}…`;
}
