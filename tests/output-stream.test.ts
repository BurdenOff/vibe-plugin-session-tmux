/**
 * tmux pane output stream for session recording (BOFF-25792). tmux itself is
 * replaced by a fake that records its arguments; the test writes to the pipe
 * file the way `cat >> file` would.
 */
import { afterEach, describe, expect, it } from "bun:test";
import {
  appendFileSync,
  existsSync,
  mkdtempSync,
  rmSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { pipeCommand, startPipePaneStream } from "../src/output-stream.js";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

let base = "";
afterEach(() => {
  if (base) rmSync(base, { recursive: true, force: true });
  base = "";
});

function fakeTmux(opts: { pipeOk?: boolean; alive?: () => boolean } = {}) {
  const calls: string[][] = [];
  let file = "";
  const tmux = (args: string[]): boolean => {
    calls.push(args);
    if (args[0] === "pipe-pane" && args.length === 5) {
      file = /^cat >> '(.+)'$/.exec(args[4] ?? "")?.[1] ?? "";
      return opts.pipeOk ?? true;
    }
    if (args[0] === "has-session") return opts.alive ? opts.alive() : true;
    return true;
  };
  return { tmux, calls, file: () => file };
}

describe("pipeCommand", () => {
  it("quotes a safe path and refuses anything a shell could misread", () => {
    expect(pipeCommand("/tmp/vibe-rec-abc/output")).toBe(
      "cat >> '/tmp/vibe-rec-abc/output'",
    );
    expect(() => pipeCommand("/tmp/it's/output")).toThrow();
    expect(() => pipeCommand("/tmp/$(rm -rf)/output")).toThrow();
  });
});

describe("startPipePaneStream", () => {
  it("pipes the pane's output only and delivers what is written, in order", async () => {
    base = mkdtempSync(join(tmpdir(), "rec-test-"));
    const t = fakeTmux();
    const chunks: string[] = [];
    const stream = await startPipePaneStream({
      target: "vibe-s1",
      onData: (c) => chunks.push(c),
      onEnd: () => undefined,
      tmux: t.tmux,
      baseDir: base,
      pollMs: 5,
    });
    expect(t.calls[0]?.slice(0, 4)).toEqual([
      "pipe-pane",
      "-O",
      "-t",
      "vibe-s1",
    ]);
    const file = t.file();
    expect(statSync(dirname(file)).mode & 0o777).toBe(0o700);
    expect(statSync(file).mode & 0o777).toBe(0o600);

    appendFileSync(file, "\u001b[32mgreen\u001b[0m\r\n");
    await wait(20);
    // A multi-byte character split across two writes arrives whole.
    const euro = Buffer.from("€");
    appendFileSync(file, euro.subarray(0, 1));
    await wait(20);
    appendFileSync(file, euro.subarray(1));
    await stream.stop();

    expect(chunks.join("")).toBe("\u001b[32mgreen\u001b[0m\r\n€");
    expect(t.calls.at(-1)).toEqual(["pipe-pane", "-t", "vibe-s1"]);
    expect(existsSync(dirname(file))).toBe(false);
    await stream.stop();
  });

  it("ends by itself when the session is gone", async () => {
    base = mkdtempSync(join(tmpdir(), "rec-test-"));
    let alive = true;
    const t = fakeTmux({ alive: () => alive });
    const ends: string[] = [];
    const chunks: string[] = [];
    await startPipePaneStream({
      target: "vibe-s1",
      onData: (c) => chunks.push(c),
      onEnd: (r) => ends.push(r),
      tmux: t.tmux,
      baseDir: base,
      pollMs: 1_000,
      aliveCheckMs: 5,
    });
    appendFileSync(t.file(), "last words");
    alive = false;
    await wait(30);
    expect(ends).toEqual(["session ended"]);
    expect(chunks.join("")).toBe("last words");
    expect(existsSync(dirname(t.file()))).toBe(false);
  });

  it("fails and leaves nothing behind when tmux refuses the pipe", async () => {
    base = mkdtempSync(join(tmpdir(), "rec-test-"));
    const t = fakeTmux({ pipeOk: false });
    await expect(
      startPipePaneStream({
        target: "vibe-s1",
        onData: () => undefined,
        onEnd: () => undefined,
        tmux: t.tmux,
        baseDir: base,
      }),
    ).rejects.toThrow("tmux could not pipe the output of vibe-s1");
    expect(existsSync(dirname(t.file()))).toBe(false);
  });
});
