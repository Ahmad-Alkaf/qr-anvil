import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getAccount, getNextVisit } from "@/lib/ar/account";
import {
  ApiError,
  createCodeRecorder,
  createEditableCode,
  getChangedFields,
  getVisualPayload,
  type GeneratePayload,
  type Reservation,
} from "@/lib/ar/api";
import { DesignSaver } from "@/lib/ar/design-saver";
import {
  AR_DRAFT_KEY,
  AR_DRAFT_MAX_AGE_MS,
  DEFAULT_DESIGN,
  EMPTY_WORK,
  leaveWork,
  saveDraft,
  takeDraft,
  withLogo,
  type GeneratorWork,
} from "@/lib/ar/draft";
import { getFormContent } from "@/lib/ar/form";
import { getPrintWidth } from "@/lib/ar/print-width";
import { forgetWorkEverywhere, onSignOutElsewhere } from "@/lib/ar/sign-out-signal";
import { getTrackableDestination, qrGenerateSchema, qrPatchSchema } from "@/lib/qr";
import { memoryStorage } from "./helpers/memory-storage";

// A fixed time, so no test depends on the clock of the run.
const NOW = Date.UTC(2026, 11, 23, 12, 0, 0);
const LOGO = "data:image/png;base64,iVBORw0KGgo=";

const WORK: GeneratorWork = {
  type: "URL",
  isEditable: true,
  form: { ...EMPTY_WORK.form, link: "example.com/menu", phone: "0501234567" },
  design: { ...DEFAULT_DESIGN, foreground: "#1e3a8a", errorCorrection: "H" },
  logo: { name: "شعار.png", image: LOGO },
};

describe("draft of the Arabic generator", () => {
  it("gives the work back one time after the sign-in", () => {
    const storage = memoryStorage();
    saveDraft(storage, WORK, null, NOW);
    expect(takeDraft(storage, "user-1", NOW + 5 * 60_000)).toEqual(WORK);
    expect(takeDraft(storage, "user-1", NOW + 5 * 60_000)).toBeNull();
  });

  it("removes the work of a user when another user signs in", () => {
    const storage = memoryStorage();
    saveDraft(storage, WORK, "user-1", NOW);
    expect(takeDraft(storage, "user-2", NOW)).toBeNull();
    expect(storage.data.size).toBe(0);
  });

  it("hides the work after the session ended, and gives it back to the same user", () => {
    const storage = memoryStorage();
    saveDraft(storage, WORK, "user-1", NOW);
    expect(takeDraft(storage, null, NOW)).toBe("signed-out");
    expect(takeDraft(storage, "user-1", NOW)).toEqual(WORK);
  });

  it("gives the work back to the same user, when that user is known", () => {
    const storage = memoryStorage();
    saveDraft(storage, WORK, "user-1", NOW);
    expect(takeDraft(storage, undefined, NOW)).toBe("wait");
    expect(takeDraft(storage, "user-1", NOW)).toEqual(WORK);
  });

  it("never stores the Wi-Fi network and its password", () => {
    const storage = memoryStorage();
    const form = {
      ...WORK.form,
      wifiName: "Coffee House",
      wifiPassword: "secret-pass",
      wifiHidden: true,
    };
    saveDraft(storage, { ...WORK, type: "WIFI", isEditable: false, form }, null, NOW);
    expect([...storage.data.values()].join()).not.toMatch(/Coffee House|secret-pass/);
    expect(takeDraft(storage, null, NOW)).toEqual({
      ...WORK,
      type: "WIFI",
      isEditable: false,
    });
  });

  it("forgets the work after its time", () => {
    const storage = memoryStorage();
    saveDraft(storage, WORK, null, NOW);
    expect(takeDraft(storage, null, NOW + AR_DRAFT_MAX_AGE_MS)).toEqual(WORK);
    saveDraft(storage, WORK, null, NOW);
    expect(takeDraft(storage, null, NOW + AR_DRAFT_MAX_AGE_MS + 1)).toBeNull();
  });

  it("removes an old draft when the user removed the work", () => {
    const storage = memoryStorage();
    saveDraft(storage, WORK, null, NOW);
    saveDraft(storage, EMPTY_WORK, null, NOW);
    expect(storage.data.size).toBe(0);
  });

  it.each([
    ["no draft", undefined],
    ["text", "text"],
    ["an older format", JSON.stringify({ savedAt: NOW, work: WORK })],
    [
      "a logo from another site",
      JSON.stringify({
        savedAt: NOW,
        owner: null,
        work: { ...WORK, logo: { name: "x", image: "https://example.com/x.png" } },
      }),
    ],
  ])("ignores %s", (_name, value) => {
    const storage = memoryStorage(value === undefined ? {} : { [AR_DRAFT_KEY]: value });
    expect(takeDraft(storage, null, NOW)).toBeNull();
  });

  it("works without storage", () => {
    const blocked = () => {
      throw new Error("blocked");
    };
    const storage = { getItem: blocked, setItem: blocked, removeItem: blocked };
    expect(() => saveDraft(storage, WORK, null, NOW)).not.toThrow();
    expect(takeDraft(storage, null, NOW)).toBeNull();
  });
});

describe("leaveWork", () => {
  const leave = (changes: Partial<Parameters<typeof leaveWork>[1]>) => {
    const storage = memoryStorage({ [AR_DRAFT_KEY]: "an earlier draft" });
    const last = {
      work: WORK,
      userId: "user-1",
      isSaved: false,
      isSigningOut: false,
      isDraftWaiting: false,
    };
    leaveWork(storage, { ...last, ...changes });
    return storage;
  };

  it("keeps the work for the same user", () => {
    expect(takeDraft(leave({}), "user-1")).toEqual(WORK);
    expect(takeDraft(leave({}), "user-2")).toBeNull();
  });

  it.each([
    ["at a sign-out", { isSigningOut: true }],
    ["when it is already a saved code", { isSaved: true }],
    ["when the user removed all of it", { work: EMPTY_WORK }],
  ])("keeps nothing %s", (_name, changes) => {
    expect(leave(changes).data.size).toBe(0);
  });

  it("does not replace a draft that waits with the empty work", () => {
    const storage = leave({ work: EMPTY_WORK, isDraftWaiting: true });
    expect(storage.data.get(AR_DRAFT_KEY)).toBe("an earlier draft");
    expect(takeDraft(leave({ isDraftWaiting: true }), "user-1")).toEqual(WORK);
  });
});

describe("a sign-out", () => {
  it("removes the draft, and reaches the other tabs until they stop to listen", async () => {
    const storage = memoryStorage();
    saveDraft(storage, WORK, "user-1", NOW);
    const stopped = vi.fn();
    onSignOutElsewhere(stopped)();
    await new Promise<void>((resolve) => {
      const stop = onSignOutElsewhere(() => {
        stop();
        resolve();
      });
      forgetWorkEverywhere(storage);
    });
    expect(storage.data.size).toBe(0);
    expect(stopped).not.toHaveBeenCalled();
  });
});

describe("getAccount", () => {
  const waiting = { isLoaded: false, userId: undefined };
  const nobody = { isLoaded: true, userId: null };

  it("knows a sign-out from the first page load and from an ended session", () => {
    expect(getAccount(waiting, null, false)).toEqual({
      state: "unknown",
      userId: undefined,
      isSigningOut: false,
    });
    // Clerk takes the user away before its request, and again at the end.
    expect(getAccount(waiting, "user-1", false).isSigningOut).toBe(true);
    expect(getAccount(waiting, "user-1", true).isSigningOut).toBe(true);
    // The session ended: Clerk answers directly.
    expect(getAccount(nobody, "user-1", false)).toEqual({
      state: "signed-out",
      userId: null,
      isSigningOut: false,
    });
  });

  it("does not wait longer than some seconds for Clerk", () => {
    expect(getAccount(waiting, null, true).state).toBe("signed-out");
    expect(getAccount({ isLoaded: true, userId: "user-1" }, null, true).state).toBe(
      "signed-in",
    );
  });
});

describe("getNextVisit", () => {
  const number = (userId: string | null | undefined, next: string | null | undefined) =>
    getNextVisit({ userId, number: 1 }, next).number;

  it("starts a new visit when the user signs out, changes, or loses the session", () => {
    expect(getNextVisit({ userId: "user-1", number: 1 }, null)).toEqual({
      userId: null,
      number: 2,
    });
    expect(number("user-1", "user-2")).toBe(2);
  });

  it("continues the visit at a sign-in and while Clerk does not answer", () => {
    expect(number(null, "user-1")).toBe(1);
    expect(number(undefined, "user-1")).toBe(1);
    const visit = { userId: "user-1", number: 1 };
    expect(getNextVisit(visit, undefined)).toBe(visit);
    expect(getNextVisit(visit, "user-1")).toBe(visit);
  });
});

describe("withLogo", () => {
  it("changes only the logo and the error correction level", () => {
    const logo = { name: "new.png", image: LOGO };
    const before = {
      ...WORK,
      logo: null,
      design: { ...WORK.design, dotType: "dots" as const },
    };
    const after = withLogo(
      { ...before, design: { ...before.design, errorCorrection: "M" } },
      logo,
    );
    expect(after).toEqual({ ...before, logo });
    expect(withLogo(after, null).design).toEqual({ ...before.design, errorCorrection: "M" });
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

  it.each([
    ["the longest WhatsApp message", "WHATSAPP", { message: "م".repeat(1000) }],
    ["the longest link", "URL", { link: `https://example.com/${"a".repeat(3980)}` }],
  ] as const)("accepts %s in an editable code", (_name, type, fields) => {
    const form = { ...EMPTY_WORK.form, phoneCountry: "966", phone: "0501234567", ...fields };
    const content = getFormContent(type, form, true);
    if (content.status !== "ok") throw new Error(content.status);
    const input = { type, content: content.content, isDirect: false };
    expect(qrGenerateSchema.safeParse(input).success).toBe(true);
    const address = getTrackableDestination(type, content.content);
    expect(getPrintWidth(address ?? "", "L")).toBeNull();
    expect(qrPatchSchema.safeParse({ destinationUrl: address }).success).toBe(true);
  });

  it("reserves a short link and activates it", async () => {
    fetchMock
      .mockReturnValueOnce(reservationAnswer("res-1"))
      .mockReturnValueOnce(codeAnswer());

    await expect(create()).resolves.toEqual({
      id: "code-1",
      shortLink: "https://qr-anvil.com/r/abc",
      hasSentDesign: true,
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
    // The code can have the design of the first try.
    await expect(create()).resolves.toMatchObject({ id: "code-1", hasSentDesign: false });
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
    await expect(create()).resolves.toMatchObject({ id: "code-1", hasSentDesign: true });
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

  describe("createCodeRecorder", () => {
    const urls = () => requests().map(({ url }) => url);
    const saved = () => answer(200, { saved: true, id: "code-1" });

    it("counts a normal code without its content, and saves it only with an account", async () => {
      fetchMock.mockImplementation(() => answer(200));
      const record = createCodeRecorder();
      expect((await record(payload, false)).isSaved).toBeUndefined();
      expect(requests()).toEqual([{ url: "/api/qr/track", body: { type: "URL" } }]);

      fetchMock.mockClear();
      fetchMock.mockImplementation(saved);
      const other = { ...payload, content: "https://example.com/other" };
      await expect((await record(other, true)).isSaved).resolves.toBe(true);
      expect(urls()).toEqual(["/api/qr/track", "/api/qr/generate"]);
    });

    it("does not count or save another format of the same code", async () => {
      fetchMock.mockImplementation(saved);
      const record = createCodeRecorder();
      await (
        await record(payload, true)
      ).isSaved;
      fetchMock.mockClear();
      await expect((await record(payload, true)).isSaved).resolves.toBe(true);
      expect(urls()).toEqual([]);
    });

    it.each([
      ["an error of the server", () => answer(500)],
      ["no connection", () => Promise.reject(new TypeError("Failed to fetch"))],
      ["an answer without a session", () => answer(200, { saved: false })],
    ])(
      "tells that the copy is not saved after %s, and tries again",
      async (_name, failure) => {
        fetchMock.mockImplementation((url) =>
          url === "/api/qr/generate" ? failure() : answer(200),
        );
        const record = createCodeRecorder();
        await expect((await record(payload, true)).isSaved).resolves.toBe(false);

        fetchMock.mockClear();
        fetchMock.mockImplementation(saved);
        await expect((await record(payload, true)).isSaved).resolves.toBe(true);
        expect(urls()).toEqual(["/api/qr/generate"]);
      },
    );
  });

  describe("DesignSaver", () => {
    const before = getVisualPayload(WORK.design, WORK.logo);
    const dots = getVisualPayload({ ...WORK.design, dotType: "dots" }, WORK.logo);
    const red = getVisualPayload({ ...WORK.design, foreground: "#7f1d1d" }, WORK.logo);
    const bodies = () => requests().map(({ body }) => body);

    beforeEach(() => {
      vi.useFakeTimers();
      fetchMock.mockImplementation(() => answer(200));
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it("saves the changed fields a short time after the last change", async () => {
      const saver = new DesignSaver("code-1", before, before);
      saver.setDesign(dots);
      saver.setDesign(red);
      await vi.advanceTimersByTimeAsync(700);
      expect(bodies()).toEqual([]);
      await vi.advanceTimersByTimeAsync(200);
      expect(requests()).toEqual([
        { url: "/api/qr/code-1", body: { foregroundColor: "#7f1d1d" } },
      ]);
      expect(saver.hasChanges()).toBe(false);
    });

    it("saves the full design when the stored one is not known", async () => {
      const saver = new DesignSaver("code-1", red, null);
      saver.setDesign(red);
      await vi.advanceTimersByTimeAsync(1000);
      expect(bodies()).toEqual([red]);
      expect(qrPatchSchema.safeParse(red).success).toBe(true);
    });

    it("does not lose a change when the user leaves before the delay ends", async () => {
      const saver = new DesignSaver("code-1", before, before);
      saver.setDesign(dots);
      saver.leave();
      expect(bodies()).toEqual([{ dotType: "dots" }]);
      await vi.advanceTimersByTimeAsync(1000);
      expect(bodies()).toHaveLength(1);
    });

    it("ends `flush` after the server has the change", async () => {
      let finish = () => {};
      fetchMock.mockImplementation(
        () =>
          new Promise((resolve) => {
            finish = () => resolve(new Response("{}"));
          }),
      );
      const saver = new DesignSaver("code-1", before, before);
      saver.setDesign(dots);
      let isDone = false;
      const flushed = saver.flush().then(() => (isDone = true));
      await vi.advanceTimersByTimeAsync(10);
      expect([isDone, saver.state]).toEqual([false, "saving"]);
      finish();
      await flushed;
      expect([isDone, saver.state]).toEqual([true, "saved"]);
    });

    it("tells a failed save, and sends the change again", async () => {
      fetchMock.mockImplementationOnce(() => answer(500));
      const saver = new DesignSaver("code-1", before, before);
      saver.setDesign(dots);
      await saver.flush();
      expect(saver.state).toBe("error");
      await saver.flush();
      expect(saver.state).toBe("saved");
      expect(bodies()).toEqual([{ dotType: "dots" }, { dotType: "dots" }]);
    });
  });
});
