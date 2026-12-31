import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { FeedbackCard } from "./components/feedback-card";
import { dismissedMessage, DISMISSED_MESSAGE, feedbackStateOf, keptMessage, NO_FEEDBACK, REASONS } from "./view";

const actions = vi.hoisted(() => ({
  keepStoryAction: vi.fn(),
  dismissStoryAction: vi.fn(),
  clearFeedbackAction: vi.fn(),
}));
vi.mock("./actions", () => actions);

/** Les boutons sont désactivés pendant l'enregistrement : on attend qu'il finisse. */
async function clickWhenReady(name: string | RegExp) {
  const button = screen.getByRole("button", { name });
  await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(button);
}

function card(initial = NO_FEEDBACK) {
  return render(
    <FeedbackCard storyId="s1" title="PHP corrige une faille" meta="php.net" initial={initial}>
      <p>Le contenu de la carte</p>
    </FeedbackCard>,
  );
}

describe("Garder et Pas pour moi, dans le brief (étape 5.1)", () => {
  beforeEach(() => {
    for (const action of Object.values(actions)) action.mockReset().mockResolvedValue({ tone: "ok" });
  });

  test("Garder : le bouton dit « Gardée dans le carnet », et un second clic retire", async () => {
    card();
    fireEvent.click(screen.getByRole("button", { name: /^Garder/ }));
    expect(screen.getByRole("button", { name: /Gardée dans le carnet/ }).getAttribute("aria-pressed")).toBe("true");
    await waitFor(() => expect(actions.keepStoryAction).toHaveBeenCalledWith("s1", true));
    await clickWhenReady(/Gardée dans le carnet/);
    await waitFor(() => expect(actions.keepStoryAction).toHaveBeenLastCalledWith("s1", false));
  });

  test("Pas pour moi masque la carte ; une raison dit ce qu'elle change ; Annuler la remet", async () => {
    card();
    fireEvent.click(screen.getByRole("button", { name: /Pas pour moi/ }));
    expect(screen.queryByText("Le contenu de la carte")).toBeNull();
    expect(screen.getByRole("status").textContent).toContain(DISMISSED_MESSAGE);
    await waitFor(() => expect(actions.dismissStoryAction).toHaveBeenCalledWith("s1", null));

    await clickWhenReady("Trop technique pour moi");
    expect(screen.getByRole("status").textContent).toContain("Les prochains résumés sur ce genre de sujet seront plus simples");
    expect(screen.queryByRole("group", { name: /Pourquoi/ })).toBeNull();
    await waitFor(() => expect(actions.dismissStoryAction).toHaveBeenLastCalledWith("s1", "TOO_TECHNICAL"));

    await clickWhenReady("Annuler");
    expect(screen.getByText("Le contenu de la carte")).toBeTruthy();
    await waitFor(() => expect(actions.clearFeedbackAction).toHaveBeenCalledWith("s1"));
  });

  test("Annuler sur une histoire gardée la garde encore", async () => {
    card({ kept: true, dismissed: false, reason: null });
    fireEvent.click(screen.getByRole("button", { name: /Pas pour moi/ }));
    await clickWhenReady("Annuler");
    expect(screen.getByRole("button", { name: /Gardée dans le carnet/ })).toBeTruthy();
    await waitFor(() => expect(actions.keepStoryAction).toHaveBeenCalledWith("s1", true));
    expect(actions.clearFeedbackAction).not.toHaveBeenCalled();
  });

  test("un échec défait le changement et le dit", async () => {
    actions.dismissStoryAction.mockResolvedValue({ tone: "error", message: "Ta session a expiré : reconnecte-toi." });
    card();
    fireEvent.click(screen.getByRole("button", { name: /Pas pour moi/ }));
    expect((await screen.findByRole("alert")).textContent).toContain("Ta session a expiré");
    expect(screen.getByText("Le contenu de la carte")).toBeTruthy();
  });
});

describe("les mots des retours", () => {
  test("chaque raison a son effet, comme la maquette", () => {
    expect(REASONS.map((reason) => reason.label)).toEqual(["Je le savais déjà", "Pas intéressant", "Trop technique pour moi", "Pub ou marketing"]);
    expect(dismissedMessage("MARKETING")).toBe("Noté : pub ou marketing. La source sera moins mise en avant.");
    expect(dismissedMessage(null)).toBe(DISMISSED_MESSAGE);
  });

  test("« Gardée dans ton carnet, rubrique décembre 2026. », au mois de ton fuseau", () => {
    const newYearInParis = new Date("2026-12-31T23:30:00Z");
    expect(keptMessage(newYearInParis, "UTC")).toBe("Gardée dans ton carnet, rubrique décembre 2026.");
    expect(keptMessage(newYearInParis, "Europe/Paris")).toBe("Gardée dans ton carnet, rubrique janvier 2027.");
  });

  test("l'état d'une histoire d'après ta ligne UserStory", () => {
    expect(feedbackStateOf(undefined)).toEqual(NO_FEEDBACK);
    expect(feedbackStateOf({ status: "KEPT", reason: null })).toEqual({ kept: true, dismissed: false, reason: null });
    expect(feedbackStateOf({ status: "SEEN", reason: null })).toEqual(NO_FEEDBACK);
  });
});
