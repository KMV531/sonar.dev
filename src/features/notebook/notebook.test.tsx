import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { RADARS, type StoryView } from "@/features/brief/view";
import { NO_FEEDBACK } from "@/features/feedback/view";

import { NotebookEntry } from "./components/notebook-entry";
import {
  cleanNote,
  dayLabel,
  exportFileName,
  groupByMonth,
  NOTE_MAX,
  type NotebookEntry as Entry,
  notebookHref,
  readNotebookRadar,
  sinceLabel,
  toMarkdown,
} from "./view";

const mocks = vi.hoisted(() => ({ saveNoteAction: vi.fn(), keepStoryAction: vi.fn() }));
vi.mock("./actions", () => ({ saveNoteAction: mocks.saveNoteAction }));
vi.mock("@/features/feedback/actions", () => ({ keepStoryAction: mocks.keepStoryAction }));

const story = (id: string, overrides: Partial<StoryView> = {}): StoryView => ({
  id,
  title: `Histoire ${id}`,
  url: `https://exemple.dev/${id}`,
  excerpt: null,
  card: { passe: "Ce qui s'est passé.", pourquoi: "Pourquoi ça compte.", contexte: null },
  radar: RADARS[0],
  topics: [],
  type: null,
  age: "il y a 2 j",
  meta: "Exemple",
  feedback: NO_FEEDBACK,
  ...overrides,
});
const entry = (id: string, keptAt: string, overrides: Partial<Entry> = {}): Entry => ({ story: story(id), keptAt: new Date(keptAt), note: null, ...overrides });

describe("le carnet, mois par mois (étape 5.2)", () => {
  test("les plus récentes d'abord, rangées dans le mois de ton fuseau", () => {
    const entries = [
      entry("a", "2026-11-04T10:00:00Z"),
      entry("b", "2026-12-20T10:00:00Z"),
      // 23 h 30 à Greenwich le 31 décembre, déjà janvier à Paris.
      entry("c", "2026-12-31T23:30:00Z"),
    ];
    const paris = groupByMonth(entries, "Europe/Paris");
    expect(paris.map((month) => [month.name, month.countLabel, month.entries.map((e) => e.story.id)])).toEqual([
      ["Janvier 2027", "1 histoire gardée", ["c"]],
      ["Décembre 2026", "1 histoire gardée", ["b"]],
      ["Novembre 2026", "1 histoire gardée", ["a"]],
    ]);
    expect(groupByMonth(entries, "UTC")[0]).toMatchObject({ name: "Décembre 2026", countLabel: "2 histoires gardées" });
  });

  test("« 20 déc. » dans la marge ; « depuis septembre », avec l'année si ce n'est pas celle-ci", () => {
    expect(dayLabel(new Date("2026-12-20T10:00:00Z"), "Europe/Paris")).toBe("20 déc.");
    const now = new Date("2026-12-31T12:00:00Z");
    expect(sinceLabel(new Date("2026-09-03T10:00:00Z"), now, "Europe/Paris")).toBe("depuis septembre");
    expect(sinceLabel(new Date("2025-09-03T10:00:00Z"), now, "Europe/Paris")).toBe("depuis septembre 2025");
  });

  test("le filtre par radar, comme le brief", () => {
    expect(readNotebookRadar("ia")).toBe("AI");
    expect(readNotebookRadar(["mobile"])).toBe("MOBILE");
    expect(readNotebookRadar("n-importe-quoi")).toBeNull();
    expect(notebookHref("WEB")).toBe("/carnet?radar=web");
    expect(notebookHref(null)).toBe("/carnet");
  });

  test("une note propre : espaces en trop, lignes vides, longueur ; vide, elle n'existe pas", () => {
    expect(cleanNote("  Vérifier   la version\r\n\r\n\r\n\r\nde PHP  ")).toBe("Vérifier la version\n\nde PHP");
    expect(cleanNote("   \n  ")).toBeNull();
    expect(cleanNote("x".repeat(NOTE_MAX + 50))).toHaveLength(NOTE_MAX);
  });
});

describe("l'export Markdown", () => {
  const now = new Date("2026-12-31T12:00:00Z");

  test("un titre par mois, une section par histoire : ce qu'il faut retenir, pourquoi, ta note, la source", () => {
    const md = toMarkdown(
      [
        entry("b", "2026-12-20T10:00:00Z", {
          story: story("b", { title: "Next.js 17 : le *cache* change", topics: ["Next.js"] }),
          note: "Relire mes pages\nqui lisent Postgres",
        }),
        entry("a", "2026-11-04T10:00:00Z", { story: story("a", { card: null, excerpt: "Un extrait de la source.", url: "https://ex.dev/a (b)" }) }),
      ],
      { now, timeZone: "Europe/Paris" },
    );
    expect(md).toContain("# Ton carnet sonar\n\nExporté le 31 décembre 2026 : 2 histoires gardées.");
    expect(md).toContain("## Décembre 2026\n\n### Next.js 17 : le \\*cache\\* change\n\n20 décembre 2026 · Web · Tes sujets : Next.js");
    expect(md).toContain("**Pourquoi ça compte.** Pourquoi ça compte.");
    expect(md).toContain("> **Ta note :** Relire mes pages\n> qui lisent Postgres");
    expect(md).toContain("[Lire l\u2019original](https://exemple.dev/b)");
    // Sans carte, l'extrait ; une URL avec espace ou parenthèse reste un lien.
    expect(md).toContain("## Novembre 2026\n\n### Histoire a\n\n4 novembre 2026 · Web\n\nUn extrait de la source.\n\n[Lire");
    expect(md).toContain("(https://ex.dev/a%20(b%29)");
    expect(md.indexOf("Décembre")).toBeLessThan(md.indexOf("Novembre"));
  });

  test("un carnet vide, et le nom du fichier", () => {
    expect(toMarkdown([], { now, timeZone: "UTC" })).toBe("# Ton carnet sonar\n\nRien de gardé pour l\u2019instant.\n");
    expect(exportFileName(new Date("2026-12-31T23:30:00Z"), "Europe/Paris")).toBe("sonar-carnet-2027-01-01.md");
  });
});

describe("une histoire du carnet", () => {
  beforeEach(() => {
    mocks.saveNoteAction.mockReset();
    mocks.keepStoryAction.mockReset().mockResolvedValue({ tone: "ok" });
  });

  const renderEntry = (note: string | null = null) =>
    render(
      <NotebookEntry storyId="s1" title="PHP corrige une faille" initialNote={note}>
        <p>En-tête de l&apos;histoire</p>
      </NotebookEntry>,
    );

  test("ajouter une note : elle s'affiche telle que le serveur l'a gardée", async () => {
    mocks.saveNoteAction.mockResolvedValue({ tone: "ok", note: "Vérifier la version de PHP" });
    renderEntry();
    fireEvent.click(screen.getByRole("button", { name: /Ajouter une note/ }));
    fireEvent.change(screen.getByLabelText(/Ta note sur/), { target: { value: "  Vérifier la version de PHP  " } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() => expect(screen.getByText(/Vérifier la version de PHP/)).toBeTruthy());
    expect(mocks.saveNoteAction).toHaveBeenCalledWith("s1", "  Vérifier la version de PHP  ");
    expect(screen.getByRole("button", { name: /Modifier ta note/ })).toBeTruthy();
  });

  test("retirer du carnet, puis annuler : l'histoire revient, avec sa note", async () => {
    renderEntry("Ma note");
    fireEvent.click(screen.getByRole("button", { name: /Retirer du carnet/ }));
    expect(screen.getByRole("status").textContent).toContain("Retirée du carnet");
    await waitFor(() => expect(mocks.keepStoryAction).toHaveBeenCalledWith("s1", false));
    const undo = screen.getByRole("button", { name: "Annuler" });
    await waitFor(() => expect((undo as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(undo);
    expect(screen.getByText("Ma note")).toBeTruthy();
    await waitFor(() => expect(mocks.keepStoryAction).toHaveBeenLastCalledWith("s1", true));
  });

  test("une erreur du serveur est dite, la note ne change pas", async () => {
    mocks.saveNoteAction.mockResolvedValue({ tone: "error", message: "Cette histoire n\u2019est plus dans ton carnet." });
    renderEntry("Ancienne note");
    fireEvent.click(screen.getByRole("button", { name: /Modifier ta note/ }));
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect((await screen.findByRole("alert")).textContent).toContain("plus dans ton carnet");
  });
});
