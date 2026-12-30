import { describe, expect, it } from "bun:test";

import { TMUX_LIST_SESSIONS_FORMAT, parseTmuxSessionList } from "../src/index";

/**
 * BOFF-35592: `listSystemSessions` reports each session's last terminal
 * activity, which the agent sends with its heartbeat.
 */
describe("parseTmuxSessionList", () => {
  it("asks tmux for the activity time as the last field", () => {
    expect(TMUX_LIST_SESSIONS_FORMAT.endsWith(":#{session_activity}")).toBe(
      true,
    );
  });

  it("reads the creation and last activity times", () => {
    const rows = parseTmuxSessionList(
      "$1:vc-build-1a2b3c4d:2:1:1767081600:1767088800\n$2:vc-test-5e6f7a8b:1:0:1767081600:1767081660\n",
    );
    expect(rows).toEqual([
      {
        id: "$1",
        name: "vc-build-1a2b3c4d",
        windows: 2,
        attached: true,
        createdAt: "2025-12-30T08:00:00.000Z",
        lastActivityAt: "2025-12-30T10:00:00.000Z",
      },
      {
        id: "$2",
        name: "vc-test-5e6f7a8b",
        windows: 1,
        attached: false,
        createdAt: "2025-12-30T08:00:00.000Z",
        lastActivityAt: "2025-12-30T08:01:00.000Z",
      },
    ]);
  });

  it("leaves the activity out when tmux printed none or an invalid value", () => {
    const [old, bad] = parseTmuxSessionList(
      "$1:legacy:1:0:1767081600\n$2:odd:1:0:not-a-time:-5",
    );
    expect(old).not.toHaveProperty("lastActivityAt");
    expect(old?.createdAt).toBe("2025-12-30T08:00:00.000Z");
    expect(bad).not.toHaveProperty("lastActivityAt");
    expect(bad?.createdAt).toBeUndefined();
  });

  it("returns nothing for empty output", () => {
    expect(parseTmuxSessionList("")).toEqual([]);
    expect(parseTmuxSessionList("\n")).toEqual([]);
  });
});
