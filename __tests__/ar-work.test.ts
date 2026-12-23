import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  createEditableCode,
  getChangedFields,
  getVisualPayload,
  recordNormalCode,
  type GeneratePayload,
  type Reservation,
} from "@/lib/ar/api";
import {
  AR_DRAFT_KEY,
  AR_DRAFT_MAX_AGE_MS,
  DEFAULT_DESIGN,
  EMPTY_WORK,
  readDraft,
  saveDraft,
  type GeneratorWork,
} from "@/lib/ar/draft";
import { qrGenerateSchema } from "@/lib/qr";
import { memoryStorage } from "./helpers/memory-storage";

// A fixed time, so no test depends on the clock of the run.
const NOW = Date.UTC(2026, 11, 23, 12, 0, 0);
const LOGO = "data:image/png;base64,iVBORw0KGgo=";

const WORK: GeneratorWork = {
  type: "URL",
  isEditable: true,
  form: { ...EMPTY_WORK.form, link: "example.com/menu", wifiPassword: "coffee123" },
  design: { ...DEFAULT_DESIGN, foreground: "#1e3a8a", errorCorrection: "H" },
  logo: { name: "شعار.png", image: LOGO },
};

describe("draft of the Arabic generator", () => {
  it("gives all the work back after the sign-in", () => {
    const storage = memoryStorage();
    saveDraft(storage, WORK, NOW);
    expect(readDraft(storage, NOW + 5 * 60_000)).toEqual(WORK);
  });

  it("forgets the work after its time", () => {
    const storage = memoryStorage();
    saveDraft(storage, WORK, NOW);
    expect(readDraft(storage, NOW + AR_DRAFT_MAX_AGE_MS)).toEqual(WORK);
    expect(readDraft(storage, NOW + AR_DRAFT_MAX_AGE_MS + 1)).toBeNull();
  });

  it("removes an old draft when the user removed the work", () => {
    const storage = memoryStorage();
    saveDraft(storage, WORK, NOW);
    saveDraft(storage, EMPTY_WORK, NOW);
    expect(storage.data.size).toBe(0);
  });

  it.each([
    ["no draft", undefined],
    ["text", "text"],
    ["an older format", JSON.stringify({ savedAt: NOW, work: { type: "URL" } })],
    [
      "a logo from another site",
      JSON.stringify({
        savedAt: NOW,
        work: { ...WORK, logo: { name: "x", image: "https://example.com/x.png" } },
      }),
    ],
  ])("ignores %s", (_name, value) => {
    const storage = memoryStorage(value === undefined ? {} : { [AR_DRAFT_KEY]: value });
    expect(readDraft(storage, NOW)).toBeNull();
  });

  it("works without storage", () => {
    const blocked = () => {
      throw new Error("blocked");
    };
    const storage = { getItem: blocked, setItem: blocked, removeItem: blocked };
    expect(() => saveDraft(storage, WORK, NOW)).not.toThrow();
    expect(readDraft(storage, NOW)).toBeNull();
  });
});

describe("requests of the Arabic generator", () => {
  const payload: GeneratePayload = {
    type: "URL",
    content: "https://example.com/menu",
    isDirect: false,
    ...getVisualPayload(WORK.design, WORK.logo),
  };
  const fetchMock = vi.fn<typeof fetch>();
  const answer = (status: number, body: object = {}) =>
    Promise.resolve(new Response(JSON.stringify(body), { status }));
  const reservationAnswer = (id: string) => answer(200, { reservationId: id });
  const codeAnswer = () => answer(200, { id: "code-1", qrData: "https://qr-anvil.com/r/abc" });
  const requests = () =>
    fetchMock.mock.calls.map(([url, options]) => ({
      url,
      body: JSON.parse(String(options?.body)),
    }));

  let kept: Reservation | null;
  const create = () =>
    createEditableCode(payload, kept, (reservation) => {
      kept = reservation;
    });

  beforeEach(() => {
    kept = null;
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it("sends a design that the API accepts", () => {
    expect(qrGenerateSchema.safeParse(payload).success).toBe(true);
    const transparent = getVisualPayload({ ...DEFAULT_DESIGN, isTransparent: true }, null);
    expect(qrGenerateSchema.safeParse({ ...payload, ...transparent }).success).toBe(true);
    expect(transparent.backgroundColor).toBe("transparent");
  });

  it("sends only the changed fields of a design", () => {
    const before = getVisualPayload(WORK.design, WORK.logo);
    const after = getVisualPayload({ ...WORK.design, dotType: "dots" }, WORK.logo);
    expect(getChangedFields(before, after)).toEqual({ dotType: "dots" });
    expect(getChangedFields(before, before)).toEqual({});
  });

  it("reserves a short link and activates it", async () => {
    fetchMock
      .mockReturnValueOnce(reservationAnswer("res-1"))
      .mockReturnValueOnce(codeAnswer());

    await expect(create()).resolves.toEqual({
      id: "code-1",
      shortLink: "https://qr-anvil.com/r/abc",
    });
    expect(requests()).toEqual([
      { url: "/api/qr/reservations", body: { type: "URL", content: payload.content } },
      { url: "/api/qr/reservations/res-1/activate", body: payload },
    ]);
  });

  it("does not make a second code when the answer of the first try is lost", async () => {
    fetchMock
      .mockReturnValueOnce(reservationAnswer("res-1"))
      .mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(create()).rejects.toMatchObject({ status: null });

    fetchMock.mockReturnValueOnce(codeAnswer());
    await expect(create()).resolves.toMatchObject({ id: "code-1" });
    expect(requests().map(({ url }) => url)).toEqual([
      "/api/qr/reservations",
      "/api/qr/reservations/res-1/activate",
      "/api/qr/reservations/res-1/activate",
    ]);
  });

  it("makes a new reservation when the first one ended", async () => {
    kept = { id: "res-old", type: "URL", content: payload.content };
    fetchMock
      .mockReturnValueOnce(answer(404))
      .mockReturnValueOnce(reservationAnswer("res-2"))
      .mockReturnValueOnce(codeAnswer());
    await expect(create()).resolves.toMatchObject({ id: "code-1" });
    expect(kept?.id).toBe("res-2");
  });

  it("does not use a reservation of another content", async () => {
    kept = { id: "res-old", type: "URL", content: "https://example.com/other" };
    fetchMock
      .mockReturnValueOnce(reservationAnswer("res-2"))
      .mockReturnValueOnce(codeAnswer());
    await create();
    expect(requests().map(({ url }) => url)).not.toContain(
      "/api/qr/reservations/res-old/activate",
    );
  });

  it("tells the status of a refused request", async () => {
    fetchMock.mockReturnValueOnce(answer(401, { error: "Unauthorized" }));
    const error = await create().catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 401 });
  });

  it("counts a normal code without its content, and saves it only with an account", async () => {
    fetchMock.mockImplementation(() => answer(200));
    await recordNormalCode(payload, false);
    expect(requests()).toEqual([{ url: "/api/qr/track", body: { type: "URL" } }]);

    fetchMock.mockClear();
    await recordNormalCode(payload, true);
    expect(requests().map(({ url }) => url)).toEqual(["/api/qr/track", "/api/qr/generate"]);
  });
});
