// @vitest-environment node
import { describe, expect, test, vi } from "vitest";

import { toStoryCard } from "@/server/stories/cards";
import { cleanCitations, sourceLabel } from "@/server/stories/details";
import { notesAreDue } from "@/server/stories/notes";

import { chatJson, GroqRateLimitError, GroqResponseError, MODELS } from "./groq";
import { cardsPrompt } from "./prompts/card";
import { detailsPrompt } from "./prompts/details";
import { NOTES_BATCH_SIZE, notesPrompt } from "./prompts/score";
import { type AiNote, notesSchema, readStoryCard, readStoryDetails, toStoryNote } from "./schemas";

const note: AiNote = {
  id: "h1",
  importance: 3,
  nouveaute: "neuf",
  fond: "solide",
  type: "faille",
  radar: "web",
  technos: ["PHP", " WordPress ", "PHP"],
  raison: "Faille critique dans un langage très répandu",
};

const groqAnswer = (content: string, status = 200, headers: Record<string, string> = {}) =>
  new Response(
    status === 200 ? JSON.stringify({ choices: [{ message: { content } }], usage: { prompt_tokens: 900, completion_tokens: 300 } }) : content,
    { status, headers },
  );

const ask = (fetchMock: typeof fetch) =>
  chatJson({ apiKey: "gsk_test", model: MODELS.notes, system: "s", user: "u", schema: notesSchema, schemaName: "notes", fetch: fetchMock });

describe("chatJson (le client Groq)", () => {
  test("envoie le schéma en mode strict et rend la réponse vérifiée", async () => {
    const fetchMock = vi.fn().mockResolvedValue(groqAnswer(JSON.stringify({ notes: [note] })));
    const { data, usage } = await ask(fetchMock);
    expect(data.notes[0].importance).toBe(3);
    expect(usage).toEqual({ promptTokens: 900, completionTokens: 300 });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.groq.com/openai/v1/chat/completions");
    expect(init.headers.authorization).toBe("Bearer gsk_test");
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({ model: "openai/gpt-oss-20b", reasoning_effort: "low" });
    expect(body.response_format.json_schema.strict).toBe(true);
    expect(body.response_format.json_schema.schema).not.toHaveProperty("$schema");
    expect(body.response_format.json_schema.schema.additionalProperties).toBe(false);
  });

  test("un 429 donne le délai d'attente de Groq", async () => {
    const error = await ask(vi.fn().mockResolvedValue(groqAnswer("trop", 429, { "retry-after": "17" }))).catch((e) => e);
    expect(error).toBeInstanceOf(GroqRateLimitError);
    expect(error.retryAfterSeconds).toBe(17);
  });

  test("une erreur HTTP, un JSON illisible ou hors du schéma sont des réponses inutilisables", async () => {
    await expect(ask(vi.fn().mockResolvedValue(groqAnswer("panne", 500)))).rejects.toBeInstanceOf(GroqResponseError);
    await expect(ask(vi.fn().mockResolvedValue(groqAnswer("pas du JSON")))).rejects.toBeInstanceOf(GroqResponseError);
    const outOfRange = JSON.stringify({ notes: [{ ...note, importance: 7 }] });
    await expect(ask(vi.fn().mockResolvedValue(groqAnswer(outOfRange)))).rejects.toThrow(/hors du schéma/);
  });
});

describe("toStoryNote", () => {
  test("traduit la note dans les valeurs de la base", () => {
    expect(toStoryNote(note)).toEqual({
      importance: 3,
      novelty: "NEW",
      depth: "SOLID",
      type: "VULNERABILITY",
      aiRadar: "WEB",
      technos: ["PHP", "WordPress"],
    });
    expect(toStoryNote({ ...note, nouveaute: "redite", fond: "marketing", type: "nouveau_modele", radar: "ia" })).toMatchObject({
      novelty: "REPEAT",
      depth: "MARKETING",
      type: "NEW_MODEL",
      aiRadar: "AI",
    });
  });
});

describe("notesPrompt", () => {
  test("des clés courtes, l'extrait raccourci, tes sujets s'il y en a", () => {
    const prompt = notesPrompt([{ key: "h1", title: "PHP 9", excerpt: "x".repeat(500), source: "PHP" }], ["Next.js", "PHP"]);
    expect(prompt.system).toContain("Ses sujets : Next.js, PHP.");
    const list = JSON.parse(prompt.user.slice(prompt.user.indexOf("[")));
    expect(list[0]).toEqual({ id: "h1", titre: "PHP 9", extrait: "x".repeat(200), source: "PHP" });
    expect(notesPrompt([], []).system).not.toContain("Ses sujets");
  });
});

describe("notesAreDue (le rythme des lots)", () => {
  const now = new Date("2026-12-30T12:00:00Z");
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600 * 1000);

  test("un lot plein part tout de suite", () => {
    expect(notesAreDue(NOTES_BATCH_SIZE, hoursAgo(0.1), now)).toBe(true);
  });

  test("un lot incomplet attend 2 h après la dernière note", () => {
    expect(notesAreDue(3, hoursAgo(1), now)).toBe(false);
    expect(notesAreDue(3, hoursAgo(2), now)).toBe(true);
    expect(notesAreDue(3, null, now)).toBe(true);
  });

  test("rien à noter, rien à envoyer", () => {
    expect(notesAreDue(0, null, now)).toBe(false);
  });
});

describe("les cartes", () => {
  test("cardsPrompt : au plus 3 sources, extraits raccourcis, rien d'inutile", () => {
    const prompt = cardsPrompt([
      {
        key: "h1",
        title: "PHP 9",
        type: "MAJOR_RELEASE",
        technos: [],
        sources: [
          { name: "PHP", excerpt: "y".repeat(400) },
          { name: "Hacker News", excerpt: null },
          { name: "Lobsters", excerpt: null },
          { name: "dev.to", excerpt: "z" },
        ],
      },
    ]);
    expect(prompt.system).toContain("N'invente aucun chiffre");
    const [story] = JSON.parse(prompt.user.slice(prompt.user.indexOf("[")));
    expect(story).toEqual({
      id: "h1",
      titre: "PHP 9",
      type: "MAJOR_RELEASE",
      sources: [{ nom: "PHP", extrait: "y".repeat(280) }, { nom: "Hacker News" }, { nom: "Lobsters" }],
    });
  });

  test("toStoryCard nettoie la réponse, et refuse une carte vide", () => {
    expect(toStoryCard({ passe: " A. ", pourquoi: "B.", contexte: "  " })).toEqual({ passe: "A.", pourquoi: "B.", contexte: null });
    expect(toStoryCard({ passe: "A.", pourquoi: "B.", contexte: "null" })?.contexte).toBeNull();
    expect(toStoryCard({ passe: "", pourquoi: "B.", contexte: null })).toBeNull();
  });

  test("readStoryCard : une carte complète, sinon null (pas encore écrite, ou mise de côté)", () => {
    expect(readStoryCard({ passe: "A.", pourquoi: "B.", contexte: null })).toEqual({ passe: "A.", pourquoi: "B.", contexte: null });
    expect(readStoryCard(null)).toBeNull();
    expect(readStoryCard({ miseDeCote: "2026-12-30T19:00:00.000Z" })).toBeNull();
  });
});

describe("le détail", () => {
  test("detailsPrompt numérote les sources et omet un texte absent", () => {
    const prompt = detailsPrompt("Un bug de glibc", [
      { n: 1, name: "Lobsters", title: "A glibc bug", text: "Le texte." },
      { n: 2, name: "Hacker News", title: "A glibc bug", text: null },
    ]);
    expect(prompt.system).toContain("N'utilise que les numéros reçus");
    expect(prompt.user).toContain("Histoire : Un bug de glibc");
    expect(prompt.user).toMatch(/Rends la fiche en français\.$/);
    const list = JSON.parse(prompt.user.slice(prompt.user.indexOf("["), prompt.user.lastIndexOf("]") + 1));
    expect(list).toEqual([
      { n: 1, source: "Lobsters", titre: "A glibc bug", texte: "Le texte." },
      { n: 2, source: "Hacker News", titre: "A glibc bug" },
    ]);
  });

  test("cleanCitations ne garde que les numéros qui existent, une fois, dans l'ordre", () => {
    expect(cleanCitations([3, 1, 1, 9, 0, 2.5], 3)).toEqual([1, 3]);
  });

  test("sourceLabel : le site d'un article relayé, le nom d'une source officielle", () => {
    const hn = { name: "Hacker News · IA", type: "HACKERNEWS" as const };
    const lobsters = { name: "Lobsters", type: "LOBSTERS" as const };
    expect(sourceLabel("https://www.wakefield.co/research/glibc", [hn, lobsters])).toBe("wakefield.co · via Hacker News, Lobsters");
    expect(sourceLabel("https://news.ycombinator.com/item?id=1", [hn])).toBe("Hacker News");
    expect(sourceLabel("https://nextjs.org/blog/next-17", [{ name: "Next.js", type: "RSS" }, hn])).toBe("Next.js");
  });

  test("readStoryDetails : un détail complet, sinon null", () => {
    const details = {
      resume: "R.",
      faits: [{ texte: "F.", sources: [1] }],
      pourquoi: "P.",
      glossaire: [],
      sources: [{ url: "https://a.dev", titre: "T", nom: "a.dev" }],
      ecritLe: "2026-12-30T19:00:00.000Z",
    };
    expect(readStoryDetails(details)).toEqual(details);
    expect(readStoryDetails({ ...details, resume: "" })).toBeNull();
    expect(readStoryDetails(null)).toBeNull();
  });
});
