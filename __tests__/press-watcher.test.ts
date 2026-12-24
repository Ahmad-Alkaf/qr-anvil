import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PressWatcher } from "@/lib/press-watcher";

describe("PressWatcher", () => {
  let page: EventTarget;
  let press: PressWatcher;
  let stop: () => void;
  const log: string[] = [];
  const show = () => log.push("show");
  const send = (type: string, buttons = 0) =>
    page.dispatchEvent(Object.assign(new Event(type), { buttons }));
  /** The events of one task: a press takes the focus from the field. */
  const pressDown = () => {
    send("mousedown", 1);
    press.run(show);
  };
  const release = () => {
    send("mouseup");
    log.push("click");
  };

  beforeEach(() => {
    vi.useFakeTimers();
    page = new EventTarget();
    vi.stubGlobal("document", page);
    log.length = 0;
    press = new PressWatcher();
    stop = press.watch();
  });
  afterEach(() => {
    stop();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("does not wait when the user leaves the field with the keyboard", () => {
    press.run(show);
    expect(log).toEqual(["show"]);
    // Also after an earlier press.
    send("mousedown", 1);
    release();
    vi.runAllTimers();
    send("keydown");
    press.run(show);
    expect(log).toEqual(["show", "click", "show"]);
  });

  it("waits for the click of a tap", () => {
    pressDown();
    release();
    expect(log).toEqual(["click"]);
    vi.runAllTimers();
    expect(log).toEqual(["click", "show"]);
  });

  it("waits for the click of a long press", () => {
    pressDown();
    vi.advanceTimersByTime(3000);
    send("mousemove", 1);
    vi.advanceTimersByTime(3000);
    expect(log).toEqual([]);
    release();
    vi.runAllTimers();
    expect(log).toEqual(["click", "show"]);
  });

  it.each(["mousemove", "keydown"])("ends with %s when no mouseup comes", (type) => {
    pressDown();
    vi.runAllTimers();
    send(type);
    vi.runAllTimers();
    expect(log).toEqual(["show"]);
  });

  it("runs the action one time, and the click can cancel it", () => {
    pressDown();
    release();
    send("mousemove");
    vi.runAllTimers();
    send("mousemove");
    vi.runAllTimers();
    expect(log).toEqual(["click", "show"]);

    pressDown();
    release();
    press.cancel();
    vi.runAllTimers();
    expect(log).toEqual(["click", "show", "click"]);
  });

  it("stops with the page", () => {
    pressDown();
    stop();
    release();
    vi.runAllTimers();
    expect(log).toEqual(["click"]);
  });
});
