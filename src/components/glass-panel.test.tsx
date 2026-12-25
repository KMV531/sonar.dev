import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import { GlassPanel } from "./glass-panel";

describe("GlassPanel", () => {
  test("rend une div en verre par défaut", () => {
    render(<GlassPanel>contenu</GlassPanel>);
    const panel = screen.getByText("contenu");
    expect(panel.tagName).toBe("DIV");
    expect(panel.className).toContain("glass");
  });

  test("prend la balise demandée et transmet ses attributs", () => {
    render(
      <GlassPanel as="section" aria-label="Tes sujets">
        liste
      </GlassPanel>,
    );
    expect(screen.getByRole("region", { name: "Tes sujets" }).tagName).toBe("SECTION");
  });

  test("une classe passée remplace celle du panneau au lieu de s'y ajouter", () => {
    render(<GlassPanel className="rounded-xl p-6">contenu</GlassPanel>);
    const classes = screen.getByText("contenu").className.split(" ");
    expect(classes).toContain("rounded-xl");
    expect(classes).not.toContain("rounded-2xl");
    expect(classes).toContain("p-6");
  });
});
