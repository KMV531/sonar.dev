// @vitest-environment node
import { describe, expect, test, vi } from "vitest";

import { fetchRss, isVersionTitle, MAX_ITEMS_PER_FEED, parseFeed, VERSIONS_ONLY } from "./rss";

const rss2 = `<?xml version="1.0"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/">
  <channel>
    <title>PHP</title>
    <item>
      <title>PHP 8.5.1 Released &amp; more</title>
      <link>https://www.php.net/releases/8.5.1/?utm_source=rss</link>
      <description><![CDATA[<p>The PHP team <b>announces</b> PHP 8.5.1.</p>]]></description>
      <pubDate>Thu, 18 Dec 2026 10:00:00 GMT</pubDate>
    </item>
    <item>
      <title>Sans date</title>
      <link>https://www.php.net/sans-date</link>
    </item>
    <item>
      <title>Plus ancien</title>
      <link>https://www.php.net/ancien</link>
      <pubDate>Mon, 01 Dec 2026 10:00:00 GMT</pubDate>
    </item>
  </channel>
</rss>`;

const atom = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Simon Willison</title>
  <entry>
    <title type="html">Un &lt;em&gt;nouveau&lt;/em&gt; modèle</title>
    <link rel="alternate" href="https://simonwillison.net/2026/Dec/25/modele/" />
    <link rel="replies" href="https://simonwillison.net/comments" />
    <id>tag:simonwillison.net,2026:1</id>
    <updated>2026-12-25T08:00:00Z</updated>
    <summary type="html">&lt;p&gt;Résumé &amp;amp; contexte.&lt;/p&gt;</summary>
  </entry>
</feed>`;

describe("parseFeed", () => {
  test("lit un flux RSS 2.0 : titre, URL nettoyée, extrait sans HTML, date", () => {
    const items = parseFeed(rss2, "https://www.php.net/feed.atom");
    expect(items[0]).toEqual({
      url: "https://www.php.net/releases/8.5.1",
      title: "PHP 8.5.1 Released & more",
      excerpt: "The PHP team announces PHP 8.5.1.",
      publishedAt: new Date("2026-12-18T10:00:00Z"),
      points: null,
    });
  });

  test("ignore un article sans date, et trie du plus récent au plus ancien", () => {
    const items = parseFeed(rss2, "https://www.php.net/feed.atom");
    expect(items.map((i) => i.title)).toEqual(["PHP 8.5.1 Released & more", "Plus ancien"]);
  });

  test("lit un flux Atom : lien « alternate », titre et résumé en HTML", () => {
    const [item] = parseFeed(atom, "https://simonwillison.net/atom/everything/");
    expect(item.url).toBe("https://simonwillison.net/2026/Dec/25/modele");
    expect(item.title).toBe("Un nouveau modèle");
    expect(item.excerpt).toBe("Résumé & contexte.");
    expect(item.publishedAt.toISOString()).toBe("2026-12-25T08:00:00.000Z");
  });

  test("des articles qui ne diffèrent que par l'ancre la gardent (php.net), et le XHTML imbriqué est lu", () => {
    const phpAtom = `<feed xmlns="http://www.w3.org/2005/Atom">
      <entry><title>PHP 8.6.1 Released!</title><link href="https://www.php.net/index.php#2026-12-17-1" rel="alternate"/>
        <updated>2026-12-17T00:00:00Z</updated>
        <content type="xhtml"><div xmlns="http://www.w3.org/1999/xhtml"><p>The PHP team <b>announces</b> 8.6.1.</p></div></content></entry>
      <entry><title>Upcoming Critical PHP Security Release</title><link href="https://www.php.net/index.php#2026-12-16-1" rel="alternate"/>
        <updated>2026-12-16T00:00:00Z</updated></entry>
      <entry><title>Seul</title><link href="https://www.php.net/seul#ancre" rel="alternate"/><updated>2026-12-15T00:00:00Z</updated></entry>
    </feed>`;
    const items = parseFeed(phpAtom, "https://www.php.net/feed.atom");
    expect(items.map((i) => i.url)).toEqual([
      "https://www.php.net/index.php#2026-12-17-1",
      "https://www.php.net/index.php#2026-12-16-1",
      "https://www.php.net/seul",
    ]);
    expect(items[0].excerpt).toBe("The PHP team announces 8.6.1.");
  });

  test(`garde au plus ${MAX_ITEMS_PER_FEED} articles`, () => {
    const items = Array.from(
      { length: 80 },
      (_, i) => `<item><title>A${i}</title><link>https://x.dev/${i}</link><pubDate>${new Date(Date.UTC(2026, 0, 1 + i)).toUTCString()}</pubDate></item>`,
    ).join("");
    const parsed = parseFeed(`<rss><channel>${items}</channel></rss>`, "https://x.dev/feed");
    expect(parsed).toHaveLength(MAX_ITEMS_PER_FEED);
    expect(parsed[0].title).toBe("A79");
  });
});

describe("fetchRss", () => {
  test("envoie l'ETag précédent, et répond « rien de neuf » sur un 304", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 304 }));
    const outcome = await fetchRss("https://x.dev/feed", { etag: '"v1"', fetch: fetchMock });
    expect(outcome).toEqual({ status: "not-modified" });
    expect(fetchMock.mock.calls[0][1].headers["If-None-Match"]).toBe('"v1"');
  });

  test("lève une erreur sur un statut HTTP en échec", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("non", { status: 503 }));
    await expect(fetchRss("https://x.dev/feed", { fetch: fetchMock })).rejects.toThrow(/HTTP 503/);
  });

  test("rend les articles et le nouvel ETag", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(rss2, { headers: { etag: '"v2"' } }));
    const outcome = await fetchRss("https://www.php.net/feed.atom", { fetch: fetchMock });
    expect(outcome.status === "ok" && outcome.etag).toBe('"v2"');
    expect(outcome.status === "ok" && outcome.items).toHaveLength(2);
  });

  test("en mode « versions seulement », ne garde que les annonces de version de la source", async () => {
    const news = `<rss version="2.0"><channel>
      <item><title>pgbadger v14.0 has been released</title><link>https://www.postgresql.org/about/news/pgbadger-v140/</link><pubDate>Mon, 28 Dec 2026 00:00:00 +0000</pubDate></item>
      <item><title>PostgreSQL 18.8, 17.13, 16.17 and 15.21 Released!</title><link>https://www.postgresql.org/about/news/postgresql-188/</link><pubDate>Thu, 11 Feb 2027 00:00:00 +0000</pubDate></item>
      <item><title>pg_statviz 1.3: lock wait analysis for PostgreSQL 19</title><link>https://www.postgresql.org/about/news/pg-statviz-13/</link><pubDate>Wed, 23 Dec 2026 00:00:00 +0000</pubDate></item>
    </channel></rss>`;
    const fetchMock = vi.fn().mockImplementation(async () => new Response(news));
    const feed = `https://www.postgresql.org/news.rss${VERSIONS_ONLY}`;
    const outcome = await fetchRss(feed, { name: "PostgreSQL", fetch: fetchMock });
    // L'ancre n'est jamais envoyée : on demande le flux lui-même.
    expect(fetchMock.mock.calls[0][0]).toBe("https://www.postgresql.org/news.rss");
    expect(outcome.status === "ok" && outcome.items.map((item) => item.title)).toEqual([
      "PostgreSQL 18.8, 17.13, 16.17 and 15.21 Released!",
    ]);
    // Sans le nom de la source, rien plutôt que tout.
    const anonymous = await fetchRss(feed, { fetch: fetchMock });
    expect(anonymous.status === "ok" && anonymous.items).toEqual([]);
  });

  test("une annonce de version : le nom de la source, puis un numéro", () => {
    expect(isVersionTitle("PostgreSQL 19 Beta 1 Released!", "PostgreSQL")).toBe(true);
    expect(isVersionTitle("Python 3.15.3 is now available", "Python")).toBe(true);
    expect(isVersionTitle("PostgreSQL Code of Conduct Committee", "PostgreSQL")).toBe(false);
    expect(isVersionTitle("Pgpool-II 4.8.0 released.", "PostgreSQL")).toBe(false);
  });
});
