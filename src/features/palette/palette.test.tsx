import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { CommandPalette } from "./components/command-palette";
import { EMPTY_SEARCH, fold, highlight, type SearchResponse, searchWords, wordPattern } from "./view";

const mocks = vi.hoisted(() => ({ push: vi.fn(), addTopicAction: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("@/features/topics/actions", () => ({ addTopicAction: mocks.addTopicAction }));

describe("ce qu'on cherche (étape 5.3)", () => {
  test("des mots sans accents ni majuscules ; « next.js », « c++ » et « c# » restent entiers", () => {
    expect(fold("Sécurité ÇA")).toBe("securite ca");
    expect(searchWords("  Sécurité   de Next.js ")).toEqual(["securite", "de", "next.js"]);
    expect(searchWords("C++ et C#, react-native")).toEqual(["c++", "et", "c#", "react", "native"]);
    expect(searchWords("a b")).toEqual([]);
    expect(searchWords("un deux trois quatre cinq six")).toHaveLength(5);
    expect(searchWords("rust rust")).toEqual(["rust"]);
  });

  test("le motif Postgres : en début de mot, caractères spéciaux échappés", () => {
    expect(wordPattern("rust")).toBe("\\mrust");
    expect(wordPattern("next.js")).toBe("\\mnext\\.js");
    expect(wordPattern("c++")).toBe("\\mc\\+\\+");
    // Le même motif en JavaScript (\b au lieu de \m) : « rust » trouve Rust, pas « trust ».
    const js = new RegExp(wordPattern("rust").replace("\\m", "\\b"));
    expect(js.test("rust gpu driver")).toBe(true);
    expect(js.test("can it be trusted")).toBe(false);
  });

  test("le surlignage suit la même règle, accents compris", () => {
    expect(highlight("Rust et Trust", ["rust"])).toEqual([
      { text: "Rust", hit: true },
      { text: " et Trust", hit: false },
    ]);
    expect(highlight("Données de sécurité", ["securite"])).toEqual([
      { text: "Données de ", hit: false },
      { text: "sécurité", hit: true },
    ]);
    expect(highlight("Rien", [])).toEqual([{ text: "Rien", hit: false }]);
  });
});

const response = (overrides: Partial<SearchResponse>): SearchResponse => ({ ...EMPTY_SEARCH, ...overrides });

describe("la palette", () => {
  let next: SearchResponse;
  beforeEach(() => {
    next = response({ examples: ["MCP", "PHP"] });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const q = new URL(url, "http://sonar.test").searchParams.get("q") ?? "";
        return { ok: true, json: async () => ({ ...next, query: q.trim() }) } as Response;
      }),
    );
    mocks.push.mockReset();
    mocks.addTopicAction.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  const openWithKeyboard = () => act(() => void fireEvent.keyDown(document, { key: "k", ctrlKey: true }));

  test("Ctrl+K l'ouvre ; vide, elle propose tes sujets et « Aller à » ; Échap la ferme", async () => {
    render(<CommandPalette />);
    openWithKeyboard();
    expect(screen.getByRole("dialog", { name: "Palette ⌘K" })).toBeTruthy();
    expect(await screen.findByRole("button", { name: "MCP" })).toBeTruthy();
    expect(screen.getByRole("option", { name: /Le brief/ })).toBeTruthy();
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  test("taper cherche ; ↓ puis Entrée ouvre la deuxième histoire", async () => {
    next = response({
      follow: { kind: "followed", name: "Rust" },
      stories: [
        { id: "s1", title: "Rust 2.0 est sorti", radar: "WEB", meta: "Web, il y a 2 j" },
        { id: "s2", title: "Un pilote GPU en Rust", radar: "AI", meta: "IA, il y a 1 j" },
      ],
    });
    render(<CommandPalette />);
    fireEvent.click(screen.getByRole("button", { name: /Retrouver une histoire/ }));
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "rust" } });
    expect(await screen.findByText("Rust est déjà dans tes sujets")).toBeTruthy();
    expect(screen.getAllByText("Rust")[0].tagName).toBe("MARK");
    const input = screen.getByRole("combobox");
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(mocks.push).toHaveBeenCalledWith("/histoires/s2");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  test("« Suivre « WebGPU » » ajoute le sujet comme Réglages, et le dit", async () => {
    next = response({ follow: { kind: "new", name: "WebGPU" } });
    mocks.addTopicAction.mockResolvedValue({ tone: "ok", message: "« WebGPU » ajouté." });
    render(<CommandPalette />);
    openWithKeyboard();
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "webgpu" } });
    const option = await screen.findByRole("option", { name: /Suivre «\u00a0WebGPU\u00a0»/ });
    fireEvent.click(option);
    await waitFor(() => expect(screen.getByText("WebGPU est dans tes sujets")).toBeTruthy());
    const form = mocks.addTopicAction.mock.calls[0][0] as FormData;
    expect(form.get("name")).toBe("WebGPU");
    // Entrée ne le redemande pas.
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Enter" });
    expect(mocks.addTopicAction).toHaveBeenCalledTimes(1);
  });
});
