import { describe, expect, it } from "vitest";
import {
  GENERATOR_DRAFT_KEY,
  GENERATOR_DRAFT_MAX_AGE_MS,
  getGeneratorPath,
  getGeneratorSignInHref,
  saveGeneratorDraft,
  takeGeneratorDraft,
} from "@/lib/generator-draft";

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

describe("generator draft", () => {
  it("returns a saved Tracked URL draft one time, on the same page", () => {
    const storage = memoryStorage();
    saveGeneratorDraft(
      storage,
      { path: "/", type: "URL", isDirect: false, content: "https://example.com/menu" },
      NOW,
    );

    expect(takeGeneratorDraft(storage, "/", NOW + 60_000)).toEqual({
      path: "/",
      type: "URL",
      isDirect: false,
      content: "https://example.com/menu",
    });
    expect(storage.data.has(GENERATOR_DRAFT_KEY)).toBe(false);
    expect(takeGeneratorDraft(storage, "/", NOW + 60_000)).toBeNull();
  });

  it("keeps the mode with no content, and a Direct PDF draft", () => {
    const empty = memoryStorage();
    saveGeneratorDraft(empty, { path: "/", type: "URL", isDirect: false, content: "" }, NOW);
    expect(takeGeneratorDraft(empty, "/", NOW)).toMatchObject({ isDirect: false, content: "" });

    const pdf = memoryStorage();
    saveGeneratorDraft(
      pdf,
      { path: "/qr-types/pdf", type: "PDF", isDirect: true, content: "https://example.com/a.pdf" },
      NOW,
    );
    expect(takeGeneratorDraft(pdf, "/qr-types/pdf", NOW)).toMatchObject({
      type: "PDF",
      isDirect: true,
      content: "https://example.com/a.pdf",
    });
  });

  it("keeps Plain Text content", () => {
    const storage = memoryStorage();
    saveGeneratorDraft(storage, { path: "/", type: "PLAIN_TEXT", isDirect: true, content: "Table 4" }, NOW);
    expect(takeGeneratorDraft(storage, "/", NOW)?.content).toBe("Table 4");
  });

  it("keeps only the type and the mode for types with more than one field", () => {
    const storage = memoryStorage();
    saveGeneratorDraft(
      storage,
      { path: "/qr-types/whatsapp", type: "WHATSAPP", isDirect: false, content: '{"phone":"1"}' },
      NOW,
    );
    expect(takeGeneratorDraft(storage, "/qr-types/whatsapp", NOW)).toEqual({
      path: "/qr-types/whatsapp",
      type: "WHATSAPP",
      isDirect: false,
      content: "",
    });
  });

  it("does not keep content over the content limit", () => {
    const storage = memoryStorage();
    saveGeneratorDraft(storage, { path: "/", type: "URL", isDirect: false, content: "x".repeat(4001) }, NOW);
    expect(takeGeneratorDraft(storage, "/", NOW)?.content).toBe("");
  });

  it("replaces an older draft", () => {
    const storage = memoryStorage();
    saveGeneratorDraft(storage, { path: "/", type: "URL", isDirect: false, content: "https://a.example" }, NOW);
    saveGeneratorDraft(storage, { path: "/", type: "URL", isDirect: true, content: "https://b.example" }, NOW);
    expect(takeGeneratorDraft(storage, "/", NOW)?.content).toBe("https://b.example");
  });

  it("ignores and removes a draft of another page", () => {
    const storage = memoryStorage();
    saveGeneratorDraft(storage, { path: "/", type: "URL", isDirect: false, content: "https://a.example" }, NOW);
    expect(takeGeneratorDraft(storage, "/qr-types/wifi", NOW)).toBeNull();
    expect(storage.data.size).toBe(0);
  });

  it("ignores a draft that is too old or far in the future", () => {
    const old = memoryStorage();
    saveGeneratorDraft(old, { path: "/", type: "URL", isDirect: false, content: "https://a.example" }, NOW);
    expect(takeGeneratorDraft(old, "/", NOW + GENERATOR_DRAFT_MAX_AGE_MS + 1)).toBeNull();
    expect(old.data.size).toBe(0);

    const future = memoryStorage();
    saveGeneratorDraft(future, { path: "/", type: "URL", isDirect: false, content: "https://a.example" }, NOW + 61_000);
    expect(takeGeneratorDraft(future, "/", NOW)).toBeNull();
  });

  it("accepts a small clock correction during the sign-in", () => {
    const storage = memoryStorage();
    saveGeneratorDraft(storage, { path: "/", type: "URL", isDirect: false, content: "https://a.example" }, NOW + 2_000);
    expect(takeGeneratorDraft(storage, "/", NOW)?.content).toBe("https://a.example");
  });

  it("ignores invalid stored values", () => {
    const valid = { path: "/", type: "URL", isDirect: false, content: "x", savedAt: NOW };
    for (const raw of [
      "not json",
      "null",
      "[]",
      JSON.stringify({ ...valid, type: "NOPE" }),
      JSON.stringify({ ...valid, isDirect: "no" }),
      JSON.stringify({ ...valid, content: 5 }),
      JSON.stringify({ ...valid, savedAt: undefined }),
    ]) {
      const storage = memoryStorage({ [GENERATOR_DRAFT_KEY]: raw });
      expect(takeGeneratorDraft(storage, "/", NOW)).toBeNull();
      expect(storage.data.size).toBe(0);
    }
  });

  it("does not throw when the storage throws", () => {
    const fail = () => {
      throw new Error("blocked");
    };
    const broken = { getItem: fail, setItem: fail, removeItem: fail };
    expect(() =>
      saveGeneratorDraft(broken, { path: "/", type: "URL", isDirect: false, content: "x" }, NOW),
    ).not.toThrow();
    expect(takeGeneratorDraft(broken, "/", NOW)).toBeNull();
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
    for (const path of [null, "", "//example.com/x", "/\\example.com/x", "https://example.com/"]) {
      expect(getGeneratorPath(path)).toBe("/");
      expect(getGeneratorSignInHref(path)).toBe("/sign-in?redirect_url=%2F%23generator");
    }
  });
});
