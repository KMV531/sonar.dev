import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// Sans les globales de Vitest, Testing Library ne vide pas le DOM tout seul.
afterEach(() => {
  cleanup();
});
