/**
 * Raw output stream of a tmux pane for session recording (BOFF-25792).
 *
 * `tmux pipe-pane -O` copies everything the pane's program writes to a shell
 * command. The command appends it to a private file (a fresh 0700 directory,
 * removed on stop), and the stream reads the new bytes of that file a few
 * times a second. This keeps the exact byte stream (colours, cursor moves,
 * full-screen programs) without attaching a client to the session, so the
 * window size and the people working in it are not affected. Keystrokes are
 * not piped (`-O` is output only).
 *
 * tmux keeps one pipe per pane: starting a stream replaces a pipe another
 * tool had opened on the same pane, and stopping closes it.
 */

import {
  closeSync,
  fstatSync,
  mkdtempSync,
  openSync,
  readSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export interface OutputStreamHandle {
  stop(): Promise<void>;
}

export interface PipePaneStreamOptions {
  /** tmux target (session name). */
  target: string;
  onData: (chunk: string) => void;
  onEnd: (reason: string) => void;
  /** Runs `tmux <args>`; true on success. */
  tmux: (args: string[]) => boolean;
  /** Where the private directory is made (tests). */
  baseDir?: string;
  pollMs?: number;
  /** How often the pane is checked to still exist. */
  aliveCheckMs?: number;
}

const DEFAULT_POLL_MS = 200;
const DEFAULT_ALIVE_MS = 3_000;
const READ_CHUNK_BYTES = 256 * 1024;
/** A path the shell command can quote safely. */
const SAFE_PATH = /^[A-Za-z0-9/._\-:\\ ]+$/;

/** The shell command tmux runs for the pipe. */
export function pipeCommand(file: string): string {
  if (!SAFE_PATH.test(file) || file.includes("'")) {
    throw new Error("the recording file path cannot be passed to tmux safely");
  }
  return `cat >> '${file}'`;
}

export async function startPipePaneStream(
  options: PipePaneStreamOptions,
): Promise<OutputStreamHandle> {
  const dir = mkdtempSync(join(options.baseDir ?? tmpdir(), "vibe-rec-"));
  const file = join(dir, "output");
  let fd: number | null = null;
  const cleanup = (): void => {
    if (fd !== null) {
      try {
        closeSync(fd);
      } catch {
        // already closed
      }
      fd = null;
    }
    rmSync(dir, { recursive: true, force: true });
  };

  try {
    writeFileSync(file, "", { mode: 0o600 });
    fd = openSync(file, "r");
    if (
      !options.tmux([
        "pipe-pane",
        "-O",
        "-t",
        options.target,
        pipeCommand(file),
      ])
    ) {
      throw new Error(`tmux could not pipe the output of ${options.target}`);
    }
  } catch (err) {
    cleanup();
    throw err;
  }

  const decoder = new TextDecoder("utf-8");
  const buffer = Buffer.alloc(READ_CHUNK_BYTES);
  let offset = 0;
  let stopped = false;

  const drain = (): void => {
    if (fd === null) return;
    let size: number;
    try {
      size = fstatSync(fd).size;
    } catch {
      return;
    }
    while (offset < size) {
      const n = readSync(fd, buffer, 0, buffer.length, offset);
      if (n <= 0) break;
      offset += n;
      const text = decoder.decode(buffer.subarray(0, n), { stream: true });
      if (text) options.onData(text);
    }
  };

  const poll = setInterval(() => {
    if (!stopped) drain();
  }, options.pollMs ?? DEFAULT_POLL_MS);

  const end = (reason: string): void => {
    if (stopped) return;
    stopped = true;
    clearInterval(poll);
    clearInterval(alive);
    drain();
    const rest = decoder.decode();
    if (rest) options.onData(rest);
    cleanup();
    options.onEnd(reason);
  };

  const alive = setInterval(() => {
    if (stopped) return;
    if (!options.tmux(["has-session", "-t", options.target])) {
      end("session ended");
    }
  }, options.aliveCheckMs ?? DEFAULT_ALIVE_MS);

  return {
    async stop(): Promise<void> {
      if (stopped) return;
      stopped = true;
      clearInterval(poll);
      clearInterval(alive);
      // Without a command, pipe-pane closes the pane's pipe.
      options.tmux(["pipe-pane", "-t", options.target]);
      drain();
      const rest = decoder.decode();
      if (rest) options.onData(rest);
      cleanup();
    },
  };
}
