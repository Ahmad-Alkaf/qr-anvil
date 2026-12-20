import { afterEach, describe, expect, it, vi } from "vitest";
import {
  KEEPALIVE_MAX_BODY_BYTES,
  postInBackground,
  waitAtMost,
} from "@/lib/background-request";

function okFetch() {
  return vi.fn(async () => new Response("{}", { status: 200 }));
}

describe("postInBackground", () => {
  it("sends a small JSON body with keepalive, so a download cannot cancel it", async () => {
    const fetcher = okFetch();
    const post = postInBackground("/api/qr/track", '{"type":"URL"}', fetcher);

    expect(post.keepalive).toBe(true);
    expect(fetcher).toHaveBeenCalledWith("/api/qr/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: '{"type":"URL"}',
      keepalive: true,
    });
    await expect(post.done).resolves.toBeUndefined();
  });

  it("sends a body above the keepalive limit as a normal request", () => {
    const fetcher = okFetch();
    const atLimit = postInBackground("/a", "x".repeat(KEEPALIVE_MAX_BODY_BYTES), fetcher);
    const aboveLimit = postInBackground(
      "/a",
      "x".repeat(KEEPALIVE_MAX_BODY_BYTES + 1),
      fetcher
    );

    expect(atLimit.keepalive).toBe(true);
    expect(aboveLimit.keepalive).toBe(false);
    expect(fetcher).toHaveBeenLastCalledWith(
      "/a",
      expect.objectContaining({ keepalive: false })
    );
  });

  it("counts the limit in bytes, not in characters", () => {
    // "é" is two bytes in UTF-8.
    const body = "é".repeat(KEEPALIVE_MAX_BODY_BYTES / 2 + 1);
    expect(body.length).toBeLessThan(KEEPALIVE_MAX_BODY_BYTES);
    expect(postInBackground("/a", body, okFetch()).keepalive).toBe(false);
  });

  it("keeps the limit below the 64 KiB keepalive budget for two saves and counters", () => {
    expect(2 * KEEPALIVE_MAX_BODY_BYTES + 4 * 64).toBeLessThanOrEqual(64 * 1024);
  });

  it("never rejects when the request fails", async () => {
    const rejecting = vi.fn(async () => {
      throw new TypeError("Load failed");
    });
    const throwing = vi.fn(() => {
      throw new TypeError("keepalive budget exceeded");
    }) as unknown as typeof fetch;

    await expect(postInBackground("/a", "{}", rejecting).done).resolves.toBeUndefined();
    await expect(postInBackground("/a", "{}", throwing).done).resolves.toBeUndefined();
  });
});

describe("waitAtMost", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("ends when the promise settles first", async () => {
    vi.useFakeTimers();
    let settled = false;
    const wait = waitAtMost(Promise.resolve("saved"), 4000).then(() => {
      settled = true;
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(settled).toBe(true);
    await wait;
  });

  it("ends at the time limit when the promise does not settle", async () => {
    vi.useFakeTimers();
    let settled = false;
    const wait = waitAtMost(new Promise(() => {}), 4000).then(() => {
      settled = true;
    });
    await vi.advanceTimersByTimeAsync(3999);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(settled).toBe(true);
    await wait;
  });

  it("ends without an error when the promise rejects", async () => {
    await expect(
      waitAtMost(Promise.reject(new Error("failed")), 4000)
    ).resolves.toBeUndefined();
  });
});
