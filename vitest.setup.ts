import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// src/server commence par import "server-only", qui refuse de se charger hors de Next.
vi.mock("server-only", () => ({}));

// Sans les globales de Vitest, Testing Library ne vide pas le DOM tout seul.
afterEach(() => {
  cleanup();
});
