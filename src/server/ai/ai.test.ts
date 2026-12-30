// @vitest-environment node
import { describe, expect, test, vi } from "vitest";

import { toStoryCard } from "@/server/stories/cards";
import { notesAreDue } from "@/server/stories/notes";

import { chatJson, GroqRateLimitError, GroqResponseError, MODELS } from "./groq";
import { cardsPrompt } from "./prompts/card";
import { NOTES_BATCH_SIZE, notesPrompt } from "./prompts/score";
import { type AiNote, notesSchema, readStoryCard, toStoryNote } from "./schemas";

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
