// @vitest-environment node
import { existsSync } from "node:fs";
import path from "node:path";

import { describe, expect, test } from "vitest";

import { config } from "@/proxy";

import manifest from "./manifest";

describe("la PWA", () => {
  test("le manifeste : installable, sombre, et ses icônes existent", () => {
    const app = manifest();
    expect(app).toMatchObject({ short_name: "sonar", start_url: "/", display: "standalone", lang: "fr" });
    expect(app.icons?.map((icon) => icon.purpose)).toEqual(["any", "any", "maskable"]);
    for (const icon of app.icons ?? []) expect(existsSync(path.join("public", icon.src)), icon.src).toBe(true);
  });

  test("le proxy laisse passer le manifeste et les icônes, que le navigateur demande sans cookie", () => {
    const matcher = new RegExp(`^${config.matcher[0]}$`);
    for (const open of ["/manifest.webmanifest", "/icons/icon-192.png", "/apple-icon.png", "/icon.svg"]) {
      expect(matcher.test(open), open).toBe(false);
    }
    for (const guarded of ["/", "/reglages", "/histoires/abc", "/bienvenue"]) expect(matcher.test(guarded), guarded).toBe(true);
  });
});
