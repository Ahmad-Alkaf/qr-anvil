import QRCodeStyling from "qr-code-styling";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  QRRenderTimeoutError,
  QR_RENDER_TIMEOUT_MS,
  getLogoCropRect,
  getLogoLayout,
  getLogoOptions,
  getPreparedLogoSize,
  getRenderErrorMessage,
  withTimeout,
} from "@/lib/qr-styling-options";

describe("getLogoOptions", () => {
  it("does not replace qr-code-styling defaults when there is no logo", () => {
    const hadWindow = "window" in globalThis;
    const originalWindow = globalThis.window;
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {},
    });

    try {
      expect(
        () => new QRCodeStyling({ data: "", ...getLogoOptions(null) }),
      ).not.toThrow();
    } finally {
      if (hadWindow) {
        Object.defineProperty(globalThis, "window", {
          configurable: true,
          value: originalWindow,
        });
      } else {
        Reflect.deleteProperty(globalThis, "window");
      }
    }
  });

  it("reserves the safe center area when there is a logo", () => {
    expect(
      getLogoOptions("data:image/png;base64,abc").imageOptions?.imageSize,
    ).toBe(0.7);
  });

  it("keeps background dots for the exact protection mask", () => {
    expect(getLogoOptions("data:image/png;base64,abc")).toEqual({
      image: "data:image/png;base64,abc",
      imageOptions: {
        hideBackgroundDots: false,
        imageSize: 0.7,
        margin: 0,
        // true makes the library fetch the logo, and the CSP blocks it.
        saveAsBlob: false,
      },
    });
  });

  it("does not overscan a logo by default", () => {
    expect(getLogoCropRect(500, 200, 0)).toEqual({
      x: 0,
      y: 0,
      width: 500,
      height: 200,
    });
  });

  it("applies the selected logo zoom", () => {
    expect(getLogoCropRect(500, 200, 0.1)).toEqual({
      x: -25,
      y: -10,
      width: 550,
      height: 220,
    });
    expect(getLogoCropRect(500, 200, 0.2)).toEqual({
      x: -50,
      y: -20,
      width: 600,
      height: 240,
    });
    expect(getLogoCropRect(500, 200, 0.5)).toEqual({
      x: -125,
      y: -50,
      width: 750,
      height: 300,
    });
  });

  it("keeps a wide 40 percent logo inside the safe center area", () => {
    const layout = getLogoLayout({
      safeRect: { x: 70, y: 119, width: 140, height: 42 },
      canvasWidth: 280,
      canvasHeight: 280,
      logoSize: 0.4,
      logoMargin: 0,
      logoOverscan: 0,
    });

    expect(layout.frameRect).toEqual({
      x: 100,
      y: 128,
      width: 80,
      height: 24,
    });
    expect(layout.imageRect).toEqual(layout.frameRect);
  });

  it("adds the selected margin to the protected QR area", () => {
    const layout = getLogoLayout({
      safeRect: { x: 70, y: 119, width: 140, height: 42 },
      canvasWidth: 280,
      canvasHeight: 280,
      logoSize: 0.4,
      logoMargin: 0.04,
      logoOverscan: 0,
    });

    expect(layout.protectedRect).toEqual({
      x: 88.8,
      y: 116.8,
      width: 102.4,
      height: 46.4,
    });
  });

  it("keeps more pixels without enlarging a small source", () => {
    expect(getPreparedLogoSize(512, 512, 768)).toEqual({
      width: 512,
      height: 512,
    });
    expect(getPreparedLogoSize(2400, 1200, 768)).toEqual({
      width: 768,
      height: 384,
    });
  });

  it("changes the visible logo width at every one percent step", () => {
    const options = {
      safeRect: { x: 72.5, y: 72.5, width: 135, height: 135 },
      canvasWidth: 280,
      canvasHeight: 280,
      logoMargin: 0.01,
      logoOverscan: 0,
    };
    const widths = [0.5, 0.51, 0.52].map(
      (logoSize) => getLogoLayout({ ...options, logoSize }).frameRect.width,
    );

    expect(widths[1]).toBeGreaterThan(widths[0]);
    expect(widths[2]).toBeGreaterThan(widths[1]);
  });
});

describe("withTimeout", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("rejects a render that never settles after the timeout", async () => {
    vi.useFakeTimers();
    // The promise that qr-code-styling returns for a logo that does not decode.
    const pending = new Promise<Blob>(() => {});
    const result = withTimeout(pending);
    const settled = vi.fn();
    result.catch(settled);

    await vi.advanceTimersByTimeAsync(QR_RENDER_TIMEOUT_MS - 1);
    expect(settled).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    await expect(result).rejects.toBeInstanceOf(QRRenderTimeoutError);
  });

  it("returns the value of a render that settles in time and clears the timer", async () => {
    vi.useFakeTimers();

    await expect(withTimeout(Promise.resolve("svg"))).resolves.toBe("svg");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("passes on the error of a render that fails in time", async () => {
    vi.useFakeTimers();
    const failure = new Error("render failed");

    await expect(withTimeout(Promise.reject(failure), 50)).rejects.toBe(failure);
    expect(vi.getTimerCount()).toBe(0);
  });
});

/**
 * The overflow error that the real qr-code-styling constructor throws for
 * `data`, or null when the data fits (the empty `window` stub can make a later
 * drawing step throw; that is not an overflow).
 */
function overflowError(data: string, level: "L" | "M" | "Q" | "H") {
  // qr-code-styling reads `window` in its constructor; an empty object is
  // enough to reach the capacity check.
  const hadWindow = "window" in globalThis;
  const originalWindow = globalThis.window;
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {},
  });
  try {
    new QRCodeStyling({ data, qrOptions: { errorCorrectionLevel: level } });
    return null;
  } catch (error) {
    return String(error).includes("code length overflow") ? error : null;
  } finally {
    if (hadWindow) {
      Object.defineProperty(globalThis, "window", {
        configurable: true,
        value: originalWindow,
      });
    } else {
      Reflect.deleteProperty(globalThis, "window");
    }
  }
}

describe("getRenderErrorMessage", () => {
  const editor = { hasLogo: false, level: "M", editable: true };

  it("matches the capacity of the library at the lowest level", () => {
    expect(overflowError("a".repeat(2953), "L")).toBeNull();
    expect(String(overflowError("a".repeat(2954), "L"))).toContain(
      "code length overflow",
    );
  });

  it("explains content that does not fit in one QR code", () => {
    // Too much content for level H (the level of every code with a logo),
    // but it fits at level L.
    const thrown = overflowError("a".repeat(2000), "H");

    expect(String(thrown)).toContain("code length overflow");
    expect(getRenderErrorMessage(thrown, { ...editor, hasLogo: true, level: "H" })).toBe(
      "This content is too long for a QR code with a logo. Shorten it, or remove the logo and choose a lower Scan Reliability.",
    );
    // A removed logo leaves the level at H: a lower level is still the hint.
    expect(getRenderErrorMessage(thrown, { ...editor, level: "H" })).toBe(
      "This content is too long for one QR code at this Scan Reliability. Shorten it, or choose a lower Scan Reliability.",
    );
    expect(getRenderErrorMessage(thrown, { ...editor, level: "L" })).toBe(
      "This content is too long for one QR code. Shorten it.",
    );
    expect(getRenderErrorMessage(thrown, { hasLogo: true, level: "H", editable: false })).toBe(
      "This saved content is too long for one QR code.",
    );
  });

  it("does not suggest a lower level when the content does not fit at any level", () => {
    const thrown = overflowError("a".repeat(3000), "H");

    expect(getRenderErrorMessage(thrown, { ...editor, hasLogo: true, level: "H" })).toBe(
      "This content is too long for one QR code. Shorten it.",
    );
    expect(getRenderErrorMessage(thrown, { ...editor, level: "M" })).toBe(
      "This content is too long for one QR code. Shorten it.",
    );
  });

  it("names the logo when a render with a logo times out", () => {
    const timeout = new QRRenderTimeoutError();
    expect(getRenderErrorMessage(timeout, { ...editor, hasLogo: true })).toBe(
      "The QR code could not be made with this logo. Choose another image.",
    );
    expect(getRenderErrorMessage(timeout, { hasLogo: true, level: "H", editable: false })).toBe(
      "The saved logo of this QR code could not be drawn.",
    );
    expect(getRenderErrorMessage(timeout, editor)).toBeNull();
  });

  it("returns null for other errors", () => {
    expect(
      getRenderErrorMessage(new Error("Failed to render PNG"), { ...editor, hasLogo: true }),
    ).toBeNull();
    // A value that String() cannot convert must not throw in the catch.
    expect(getRenderErrorMessage(Object.create(null), editor)).toBeNull();
  });
});
