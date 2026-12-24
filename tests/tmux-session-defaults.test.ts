import { describe, expect, it } from "bun:test";

import { applyTmuxSessionDefaults, readTmuxMouse } from "../src/index";

/**
 * Regression coverage for the browser-terminal mouse defaults.
 *
 * BOFF-33911: with `mouse off`, the ttyd/xterm.js web terminal turned every
 * mouse-wheel notch into an Up-arrow key (tmux runs in xterm's alternate
 * screen, which has no scrollback), so the wheel recalled old commands into
 * the prompt and earlier output was unreachable. Sessions now start with
 * `mouse on` so the wheel scrolls tmux history; the agent's terminal page
 * helper keeps a plain drag as a browser selection. These tests lock that in
 * at the command level (no tmux required) and, when a real tmux is present,
 * assert the option actually lands as `on`.
 */
describe("applyTmuxSessionDefaults", () => {
  it("turns tmux mouse mode on so the wheel scrolls tmux history", () => {
    const calls: string[][] = [];
    applyTmuxSessionDefaults("vibe-deadbeef", (args) => {
      calls.push(args);
      return true;
    });

    expect(calls).toContainEqual(["set", "-t", "vibe-deadbeef", "mouse", "on"]);
    expect(calls).not.toContainEqual([
      "set",
      "-t",
      "vibe-deadbeef",
      "mouse",
      "off",
    ]);
  });

  it("keeps the mouse-on copy ergonomics wired up (clipboard + drag-end bind)", () => {
    const calls: string[][] = [];
    applyTmuxSessionDefaults("vibe-deadbeef", (args) => {
      calls.push(args);
      return true;
    });

    // OSC-52 clipboard bridge stays on so a copy (when a user toggles mouse
    // back on, or an app copies) reaches the browser clipboard through ttyd.
    expect(calls).toContainEqual([
      "set",
      "-t",
      "vibe-deadbeef",
      "set-clipboard",
      "on",
    ]);
    // Drag-end in copy-mode copies and exits, so a toggled-on mouse selection
    // doesn't leave the pane stuck in copy-mode.
    const hasDragEndCopy = calls.some(
      (a) =>
        a[0] === "bind-key" &&
        a.includes("MouseDragEnd1Pane") &&
        a.includes("copy-pipe-and-cancel"),
    );
    expect(hasDragEndCopy).toBe(true);
  });

  it("scopes every option to the target session (never global)", () => {
    const calls: string[][] = [];
    applyTmuxSessionDefaults("vibe-deadbeef", (args) => {
      calls.push(args);
      return true;
    });

    for (const args of calls) {
      if (args[0] === "set" || args[0] === "set-hook") {
        // session-scoped `-t <name>`, never `-g` (which would leak onto every
        // other session sharing the tmux server).
        expect(args).toContain("-t");
        expect(args).not.toContain("-g");
      }
    }
  });

  // Integration assertion against a real tmux. Skips automatically on hosts
  // without tmux (e.g. the ubuntu-latest CI runner), so it never makes CI red.
  const tmuxAvailable =
    Bun.spawnSync(["tmux", "-V"], { stdout: "ignore", stderr: "ignore" })
      .exitCode === 0;

  it.skipIf(!tmuxAvailable)(
    "results in `mouse on` on a live tmux session",
    () => {
      const session = `vibetest${process.pid}`;
      // Dedicated socket NAME (not a path) so `-L` keeps us off a developer's
      // real tmux server.
      const sock = `vibetestsock${process.pid}`;
      const t = (args: string[]) =>
        Bun.spawnSync(["tmux", "-L", sock, ...args], {
          stdout: "pipe",
          stderr: "pipe",
        });
      try {
        t(["new-session", "-d", "-s", session, "-x", "80", "-y", "24"]);
        applyTmuxSessionDefaults(session, (args) => t(args).exitCode === 0);
        const mouse = t(["show-options", "-t", session, "-v", "mouse"])
          .stdout.toString()
          .trim();
        expect(mouse).toBe("on");
        expect(
          readTmuxMouse(session, (args) => t(args).stdout.toString()),
        ).toBe(true);
      } finally {
        t(["kill-server"]);
      }
    },
  );
});

describe("readTmuxMouse", () => {
  it("reads the effective value through a format, not the session-only option", () => {
    const calls: string[][] = [];
    const on = readTmuxMouse("vibe-x", (args) => {
      calls.push(args);
      return "1\n";
    });
    expect(on).toBe(true);
    expect(calls[0]).toEqual([
      "display-message",
      "-p",
      "-t",
      "vibe-x",
      "#{mouse}",
    ]);
    expect(readTmuxMouse("vibe-x", () => "0")).toBe(false);
  });

  it("treats an unreadable session as mouse off", () => {
    expect(
      readTmuxMouse("vibe-gone", () => {
        throw new Error("no such session");
      }),
    ).toBe(false);
  });
});
