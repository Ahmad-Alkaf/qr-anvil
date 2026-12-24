import { afterEach, describe, expect, it, vi } from "vitest";
import {
  downloadCancelsRequests,
  KEEPALIVE_BUDGET_BYTES,
  postInBackground,
  waitAtMost,
} from "@/lib/background-request";

function okFetch() {
  return vi.fn(async () => new Response("{}", { status: 200 }));
}

/** A fetch whose requests stay open until the test ends them. */
function heldFetch() {
  const pending: Array<{ resolve: () => void; reject: () => void }> = [];
  const fetcher = vi.fn(
    () =>
      new Promise<Response>((resolve, reject) => {
        pending.push({
          resolve: () => resolve(new Response("{}", { status: 200 })),
          reject: () => reject(new TypeError("Failed to fetch")),
        });
      })
  );
  return { fetcher: fetcher as unknown as typeof fetch, pending };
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

  it("gives the answer of the server, and null after a failure", async () => {
    const answer = (status: number, body: string) => async () => new Response(body, { status });
    const offline = async () => {
      throw new TypeError("Failed to fetch");
    };
    const post = (fetcher: typeof fetch) => postInBackground("/a", "{}", fetcher).answer;
    await expect(post(answer(200, `{"saved":true}`))).resolves.toEqual({ saved: true });
    await expect(post(answer(500, `{"saved":true}`))).resolves.toBeNull();
    await expect(post(answer(200, "<p>Login</p>"))).resolves.toBeNull();
    await expect(post(offline)).resolves.toBeNull();
  });

  it("sends a body above the budget as a normal request", async () => {
    const fetcher = okFetch();
    const atLimit = postInBackground("/a", "x".repeat(KEEPALIVE_BUDGET_BYTES), fetcher);
    await atLimit.done;
    const aboveLimit = postInBackground(
      "/a",
      "x".repeat(KEEPALIVE_BUDGET_BYTES + 1),
      fetcher
    );
    await aboveLimit.done;

    expect(atLimit.keepalive).toBe(true);
    expect(aboveLimit.keepalive).toBe(false);
    expect(fetcher).toHaveBeenLastCalledWith(
      "/a",
      expect.objectContaining({ keepalive: false })
    );
  });

  it("counts the budget in bytes, not in characters", async () => {
    // "é" is two bytes in UTF-8.
    const body = "é".repeat(KEEPALIVE_BUDGET_BYTES / 2 + 1);
    expect(body.length).toBeLessThan(KEEPALIVE_BUDGET_BYTES);
    const post = postInBackground("/a", body, okFetch());
    expect(post.keepalive).toBe(false);
    await post.done;
  });

  it("counts the keepalive bytes that are still in flight", async () => {
    const { fetcher, pending } = heldFetch();
    const saveBody = "x".repeat(30 * 1024);

    const first = postInBackground("/api/qr/generate", saveBody, fetcher);
    const count = postInBackground("/api/qr/track", '{"type":"URL"}', fetcher);
    // The first save is still open, so a second one does not fit.
    const second = postInBackground("/api/qr/generate", saveBody, fetcher);
    expect([first.keepalive, count.keepalive, second.keepalive]).toEqual([
      true,
      true,
      false,
    ]);

    // When the first save ends, its bytes are free again.
    pending[0].resolve();
    await first.done;
    const third = postInBackground("/api/qr/generate", saveBody, fetcher);
    expect(third.keepalive).toBe(true);

    pending.slice(1).forEach((request) => request.resolve());
    await Promise.all([count.done, second.done, third.done]);
  });

  it("keeps the bytes counted until the response body is read", async () => {
    // The browser frees the keepalive bytes after the body, not after the
    // response headers.
    let closeBody = () => {};
    let headersSent = () => {};
    const headers = new Promise<void>((resolve) => {
      headersSent = resolve;
    });
    const fetcher = vi.fn(async () => {
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('{"saved":true}'));
          closeBody = () => controller.close();
        },
      });
      headersSent();
      return new Response(stream, { status: 200 });
    }) as unknown as typeof fetch;
    const body = "x".repeat(KEEPALIVE_BUDGET_BYTES);

    const first = postInBackground("/api/qr/generate", body, fetcher);
    await headers;
    await Promise.resolve();
    const second = postInBackground("/api/qr/generate", body, okFetch());
    expect(first.keepalive).toBe(true);
    expect(second.keepalive).toBe(false);
    await second.done;

    closeBody();
    await first.done;
    const third = postInBackground("/api/qr/generate", body, okFetch());
    expect(third.keepalive).toBe(true);
    await third.done;
  });

  it("frees the bytes of a failed request", async () => {
    const { fetcher, pending } = heldFetch();
    const body = "x".repeat(KEEPALIVE_BUDGET_BYTES);

    const failed = postInBackground("/a", body, fetcher);
    expect(failed.keepalive).toBe(true);
    pending[0].reject();
    await expect(failed.done).resolves.toBeUndefined();

    const throwing = vi.fn(() => {
      throw new TypeError("keepalive limit");
    }) as unknown as typeof fetch;
    const thrown = postInBackground("/a", body, throwing);
    expect(thrown.keepalive).toBe(true);
    await expect(thrown.done).resolves.toBeUndefined();

    const next = postInBackground("/a", body, fetcher);
    expect(next.keepalive).toBe(true);
    pending[1].resolve();
    await next.done;
  });

  it("does not send a failed request again", async () => {
    const rejecting = vi.fn(async () => {
      throw new TypeError("Load failed");
    });
    await postInBackground("/a", "{}", rejecting).done;
    expect(rejecting).toHaveBeenCalledTimes(1);
  });

  it("keeps room for other keepalive requests of the page", () => {
    expect(KEEPALIVE_BUDGET_BYTES).toBeLessThanOrEqual(64 * 1024 - 16 * 1024);
  });
});

describe("downloadCancelsRequests", () => {
  it("is true only in WebKit browsers (Safari and each iOS browser)", () => {
    expect(downloadCancelsRequests({ vendor: "Apple Computer, Inc." })).toBe(true);
    expect(downloadCancelsRequests({ vendor: "Google Inc." })).toBe(false);
    expect(downloadCancelsRequests({ vendor: "" })).toBe(false);
    expect(downloadCancelsRequests(undefined)).toBe(false);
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
