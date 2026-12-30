// @vitest-environment node
import { describe, expect, test, vi } from "vitest";

import { extractArticleText, fetchArticleText, isFetchableUrl } from "./article";

const longText = "Un vrai paragraphe d'article. ".repeat(20);
const page = (body: string, headers: Record<string, string> = { "content-type": "text/html; charset=utf-8" }, status = 200) =>
  new Response(body, { status, headers });

describe("isFetchableUrl", () => {
  test("accepte un site public en http(s)", () => {
    expect(isFetchableUrl("https://wakefield.co/research/glibc")).toBe(true);
    expect(isFetchableUrl("http://example.com/")).toBe(true);
  });

  test("refuse les machines locales, les réseaux privés et les autres protocoles", () => {
    for (const url of [
      "http://localhost:3000/",
      "http://127.0.0.1/",
      "http://10.0.0.8/",
      "http://169.254.169.254/latest/meta-data",
      "http://172.20.1.1/",
      "http://192.168.1.1/",
      "http://[::1]/",
      "http://router.local/",
      "file:///etc/passwd",
      "pas une url",
    ]) {
      expect(isFetchableUrl(url), url).toBe(false);
    }
  });
});

describe("extractArticleText", () => {
  test("garde <article> sans le menu, les scripts ni le pied de page", () => {
    const html = `<html><body><nav>Menu Accueil</nav><script>alert(1)</script><article><h1>Titre</h1><p>Le &laquo; vrai &raquo; texte.</p></article><footer>© 2026</footer></body></html>`;
    expect(extractArticleText(html, 1000)).toBe("Titre Le « vrai » texte.");
  });

  test("sinon <main>, sinon <body>, coupé à la longueur demandée", () => {
    expect(extractArticleText("<body><header>X</header><main>Contenu principal</main></body>", 1000)).toBe("Contenu principal");
    expect(extractArticleText("<body><p>abcdef</p></body>", 3)).toBe("abc");
  });
});

describe("fetchArticleText", () => {
  test("lit une page HTML", async () => {
    const fetchMock = vi.fn().mockResolvedValue(page(`<article><p>${longText}</p></article>`));
    expect(await fetchArticleText("https://a.dev/post", { maxChars: 100, fetch: fetchMock })).toHaveLength(100);
    expect(fetchMock.mock.calls[0][1].redirect).toBe("manual");
  });

  test("suit une redirection publique, refuse une redirection vers un réseau privé", async () => {
    const redirect = (to: string) => new Response(null, { status: 301, headers: { location: to } });
    const ok = vi.fn().mockResolvedValueOnce(redirect("/new")).mockResolvedValueOnce(page(`<main>${longText}</main>`));
    expect(await fetchArticleText("https://a.dev/old", { maxChars: 50, fetch: ok })).not.toBeNull();
    expect(ok.mock.calls[1][0]).toBe("https://a.dev/new");

    const sneaky = vi.fn().mockResolvedValueOnce(redirect("http://169.254.169.254/"));
    expect(await fetchArticleText("https://a.dev/old", { maxChars: 50, fetch: sneaky })).toBeNull();
    expect(sneaky).toHaveBeenCalledTimes(1);
  });

  test("rien de lisible : autre chose que du HTML, une erreur, presque rien", async () => {
    const pdf = vi.fn().mockResolvedValue(page("%PDF", { "content-type": "application/pdf" }));
    expect(await fetchArticleText("https://a.dev/doc.pdf", { maxChars: 50, fetch: pdf })).toBeNull();
    const missing = vi.fn().mockResolvedValue(page("Not found", undefined, 404));
    expect(await fetchArticleText("https://a.dev/x", { maxChars: 50, fetch: missing })).toBeNull();
    const empty = vi.fn().mockResolvedValue(page("<body>Connecte-toi</body>"));
    expect(await fetchArticleText("https://a.dev/x", { maxChars: 50, fetch: empty })).toBeNull();
    const broken = vi.fn().mockRejectedValue(new TypeError("fetch failed"));
    expect(await fetchArticleText("https://a.dev/x", { maxChars: 50, fetch: broken })).toBeNull();
  });
});
