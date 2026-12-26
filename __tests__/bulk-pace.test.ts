import { afterEach, describe, expect, it, vi } from "vitest";
import { createPacer } from "@/lib/bulk/pace";

afterEach(() => vi.unstubAllGlobals());

/** React shows a new number in a task of this kind. */
const addTask = (run: () => void) => {
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = () => {
    port1.close();
    run();
  };
  port2.postMessage(null);
};

const work = (time: number) => {
  const end = performance.now() + time;
  while (performance.now() < end);
};

describe("createPacer", () => {
  it("lets the page show each new number in a long work", async () => {
    // Browsers put this one in front of the work that waits.
    vi.stubGlobal("scheduler", { yield: () => Promise.resolve() });
    const shown: number[] = [];
    const pace = createPacer();
    for (let done = 1; done <= 5; done++) {
      work(45);
      addTask(() => shown.push(done));
      await pace();
      expect(shown.at(-1)).toBe(done);
    }
  });

  it("does not wait after a short work", async () => {
    const pace = createPacer();
    let isShown = false;
    addTask(() => (isShown = true));
    await pace();
    expect(isShown).toBe(false);
  });

  it("stops the work when the user wants it", async () => {
    const controller = new AbortController();
    const pace = createPacer(controller.signal);
    work(45);
    const pause = pace();
    controller.abort("canceled");
    await expect(pause).rejects.toBe("canceled");
    await expect(pace()).rejects.toBe("canceled");
  });
});
