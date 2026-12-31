// @vitest-environment node
import { describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({ verifySession: vi.fn(), search: vi.fn() }));
vi.mock("@/server/session", () => ({ verifySession: mocks.verifySession }));
vi.mock("@/features/palette/queries", () => ({ search: mocks.search }));

import { GET } from "./route";

describe("GET /api/search", () => {
  test("sans session : 401, et rien n'est cherché", async () => {
    mocks.verifySession.mockResolvedValue(null);
    const response = await GET(new Request("http://sonar.test/api/search?q=rust"));
    expect(response.status).toBe(401);
    expect(mocks.search).not.toHaveBeenCalled();
  });

  test("avec ta session : ta recherche, jamais mise en cache", async () => {
    mocks.verifySession.mockResolvedValue({ id: "u1", email: "", name: "" });
    mocks.search.mockResolvedValue({ query: "rust", follow: null, stories: [], notes: [], examples: [] });
    const response = await GET(new Request("http://sonar.test/api/search?q=rust"));
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(mocks.search).toHaveBeenCalledWith("u1", "rust", expect.any(Date));
  });
});
