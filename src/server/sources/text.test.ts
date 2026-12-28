// @vitest-environment node
import { describe, expect, test } from "vitest";

import { canonicalUrl, urlKey } from "./canonical-url";
import { decodeEntities, stripHtml, stripMarkdown, toExcerpt } from "./text";

describe("canonicalUrl", () => {
  test("retire les paramètres de suivi, l'ancre et le « / » final", () => {
    expect(canonicalUrl("https://Blog.Example.com/post/?utm_source=x&utm_medium=y&id=3#top")).toBe(
      "https://blog.example.com/post?id=3",
    );
  });

  test("garde le protocole et le « www » : certains sites ne répondent que sur l'un", () => {
    expect(canonicalUrl("http://www.example.com/a")).toBe("http://www.example.com/a");
  });

  test("résout une adresse relative par rapport au flux", () => {
    expect(canonicalUrl("/blog/next-16", "https://nextjs.org/feed.xml")).toBe("https://nextjs.org/blog/next-16");
  });

  test("refuse ce qui n'est pas du http(s)", () => {
    expect(canonicalUrl("mailto:moi@exemple.fr")).toBeNull();
    expect(canonicalUrl("pas une url")).toBeNull();
  });

  test("urlKey rapproche http/https et www", () => {
    expect(urlKey("https://www.php.net/x?a=1")).toBe(urlKey("http://php.net/x?a=1"));
  });
});

describe("texte", () => {
  test("décode les entités nommées et numériques", () => {
    expect(decodeEntities("Tom &amp; Jerry &#8211; &#x2019;ok&rsquo; &nbsp;")).toBe("Tom & Jerry – ’ok’  ");
  });

  test("retire le HTML, les scripts et les espaces en trop", () => {
    expect(stripHtml("<p>Une <b>faille</b>\n critique</p><script>alert(1)</script>")).toBe("Une faille critique");
  });

  test("retire le Markdown des notes de version", () => {
    expect(stripMarkdown("## Nouveautés\n- **Rapide** : voir [la doc](https://x.dev)\n```js\ncode\n```")).toBe(
      "Nouveautés Rapide : voir la doc",
    );
  });

  test("coupe un extrait trop long à la fin d'un mot", () => {
    const excerpt = toExcerpt("mot ".repeat(200), 50);
    expect(excerpt?.endsWith("…")).toBe(true);
    expect(excerpt!.length).toBeLessThanOrEqual(51);
    expect(excerpt).not.toMatch(/mo…$/);
  });

  test("un extrait vide donne null", () => {
    expect(toExcerpt("   ")).toBeNull();
  });
});
