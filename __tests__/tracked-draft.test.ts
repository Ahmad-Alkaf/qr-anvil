import { describe, expect, it } from "vitest";
import {
  TRACKED_DRAFT_KEY,
  TRACKED_DRAFT_MAX_AGE_MS,
  getGeneratorSignInHref,
  saveTrackedDraft,
  takeTrackedDraft,
} from "@/lib/tracked-draft";

// A fixed time, so no test depends on the clock of the run.
const NOW = Date.UTC(2026, 11, 7, 12, 0, 0);

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    removeItem: (key: string) => {
      data.delete(key);
    },
  };
}

describe("tracked draft", () => {
  it("returns a saved URL draft one time", () => {
    const storage = memoryStorage();
    saveTrackedDraft(storage, { type: "URL", content: "https://example.com/menu" }, NOW);

    expect(takeTrackedDraft(storage, NOW + 60_000)).toEqual({
      type: "URL",
      content: "https://example.com/menu",
    });
    expect(storage.data.has(TRACKED_DRAFT_KEY)).toBe(false);
    expect(takeTrackedDraft(storage, NOW + 60_000)).toBeNull();
  });

  it("keeps a PDF draft", () => {
    const storage = memoryStorage();
    saveTrackedDraft(storage, { type: "PDF", content: "https://example.com/a.pdf" }, NOW);
    expect(takeTrackedDraft(storage, NOW)?.type).toBe("PDF");
  });

  it("does not save types with more than one field, or empty content", () => {
    const storage = memoryStorage();
    saveTrackedDraft(storage, { type: "WHATSAPP", content: '{"phone":"1"}' }, NOW);
    saveTrackedDraft(storage, { type: "URL", content: "" }, NOW);
    saveTrackedDraft(storage, { type: "URL", content: "x".repeat(4001) }, NOW);
    expect(storage.data.size).toBe(0);
  });

  it("ignores a draft that is too old or from the future, and removes it", () => {
    const old = memoryStorage();
    saveTrackedDraft(old, { type: "URL", content: "https://example.com" }, NOW);
    expect(takeTrackedDraft(old, NOW + TRACKED_DRAFT_MAX_AGE_MS + 1)).toBeNull();
    expect(old.data.size).toBe(0);

    const future = memoryStorage();
    saveTrackedDraft(future, { type: "URL", content: "https://example.com" }, NOW + 5_000);
    expect(takeTrackedDraft(future, NOW)).toBeNull();
  });

  it("ignores invalid stored values", () => {
    for (const raw of [
      "not json",
      "null",
      "[]",
      JSON.stringify({ type: "WIFI", content: "x", savedAt: NOW }),
      JSON.stringify({ type: "URL", content: 5, savedAt: NOW }),
      JSON.stringify({ type: "URL", content: "https://example.com" }),
    ]) {
      const storage = memoryStorage({ [TRACKED_DRAFT_KEY]: raw });
      expect(takeTrackedDraft(storage, NOW)).toBeNull();
      expect(storage.data.size).toBe(0);
    }
  });

  it("returns null when the storage throws", () => {
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    };
    expect(() =>
      saveTrackedDraft(broken, { type: "URL", content: "https://example.com" }, NOW),
    ).not.toThrow();
    expect(takeTrackedDraft(broken, NOW)).toBeNull();
  });
});

describe("generator sign-in link", () => {
  it("returns to the generator of the same page", () => {
    expect(getGeneratorSignInHref("/")).toBe("/sign-in?redirect_url=%2F%23generator");
    expect(getGeneratorSignInHref("/qr-types/pdf")).toBe(
      "/sign-in?redirect_url=%2Fqr-types%2Fpdf%23generator",
    );
  });

  it("uses the home page for a missing or foreign path", () => {
    expect(getGeneratorSignInHref(null)).toBe("/sign-in?redirect_url=%2F%23generator");
    expect(getGeneratorSignInHref("//example.com/x")).toBe(
      "/sign-in?redirect_url=%2F%23generator",
    );
    expect(getGeneratorSignInHref("https://example.com/")).toBe(
      "/sign-in?redirect_url=%2F%23generator",
    );
  });
});
