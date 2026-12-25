import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { createPrereqsRoutes, unsupportedPlatformReason } from "../index";

/**
 * BOFF-33914: tmux has no Windows build. On Windows the plugin must say so,
 * not answer with an apt-get command, and the package must declare the
 * platforms it runs on so the agent refuses to load it elsewhere.
 */
describe("BOFF-33914: session-tmux platform support", () => {
  it("declares the platforms it runs on in package.json", () => {
    const pkg = JSON.parse(
      readFileSync(join(import.meta.dir, "..", "..", "package.json"), "utf8"),
    ) as { os?: string[] };
    expect(pkg.os).toEqual(["linux", "darwin"]);
  });

  it("names the Windows limitation and the next step", () => {
    expect(unsupportedPlatformReason("linux")).toBeNull();
    expect(unsupportedPlatformReason("darwin")).toBeNull();
    const reason = unsupportedPlatformReason("win32");
    expect(reason).toContain("does not run on Windows");
    expect(reason).toContain("vibe-plugin-session-wezterm");
    expect(reason).toContain(
      "vibe plugin remove @vibecontrols/vibe-plugin-session-tmux",
    );
  });

  it("reports Windows prerequisites as unsupported, not as an apt-get step", async () => {
    const app = createPrereqsRoutes("win32");
    const status = (await (
      await app.handle(new Request("http://agent.local/prereqs/status"))
    ).json()) as {
      satisfied: boolean;
      unsupportedPlatform?: boolean;
      missing: Array<{ name: string; reason?: string }>;
    };
    expect(status.satisfied).toBe(false);
    expect(status.unsupportedPlatform).toBe(true);
    expect(status.missing[0]?.name).toBe("tmux");
    expect(status.missing[0]?.reason).toContain("does not run on Windows");

    const install = (await (
      await app.handle(
        new Request("http://agent.local/prereqs/install", { method: "POST" }),
      )
    ).json()) as {
      ok: boolean;
      pendingSudo: unknown[];
      installed: unknown[];
      errors: string[];
    };
    expect(install.ok).toBe(false);
    expect(install.pendingSudo).toEqual([]);
    expect(install.installed).toEqual([]);
    expect(install.errors[0]).toContain("does not run on Windows");
    expect(JSON.stringify(install)).not.toContain("apt-get");
  });
});
