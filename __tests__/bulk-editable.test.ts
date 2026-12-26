import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, type Reservation } from "@/lib/ar/api";
import {
  BULK_DRAFT_KEY,
  BULK_DRAFT_MAX_AGE_MS,
  EMPTY_WORK,
  leaveBulkWork,
  saveBulkDraft,
  takeBulkDraft,
  type BulkWork,
} from "@/lib/bulk/draft";
import {
  checkEntries,
  createCodes,
  createRowCode,
  getEditableState,
  getRowRanges,
  loadAccountCodes,
  runAlone,
} from "@/lib/bulk/editable-codes";
import { getRowKey, readList } from "@/lib/bulk/list";
import { SITE_URL } from "@/lib/constants";
import { trackedActivationSchema } from "@/lib/qr";
import { memoryStorage } from "./helpers/memory-storage";

const DESIGN = { color: "#1d4ed8", logo: null };

function getRows(count: number) {
  const text = Array.from({ length: count }, (_, i) => `Row ${i + 1}\thttps://example.com/${i + 1}`);
  return readList(text.join("\n")).rows;
}

/** An account with these codes, the newest one first. */
function getAccount(...codes: [name: string, link: string][]) {
  const links = new Map<string, string[]>();
  for (const [name, link] of codes) links.set(name, [...(links.get(name) ?? []), link]);
  return {
    links,
    shortLinks: new Map(codes.map(([name, link], i) => [getRowKey(name, link), `https://qr-anvil.com/r/${i + 1}`])),
  };
}

const fetchMock = vi.fn<typeof fetch>();
const answer = (status: number, body: object = {}) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

beforeEach(() => vi.stubGlobal("fetch", fetchMock));
afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

describe("loadAccountCodes", () => {
  it("finds the rows of the list that are codes of the account", async () => {
    const { rows } = readList("Table 1\texample.com/1\nTable 1\texample.com/2\nقائمة\texample.com/قائمة\n\texample.com/3");
    fetchMock.mockReturnValueOnce(
      answer(200, {
        remaining: 12,
        codes: [
          // The newest one is first.
          { name: "Table 1", destinationUrl: "https://example.com/1", shortUrl: "https://qr-anvil.com/r/new" },
          { name: "Table 1", destinationUrl: "https://example.com/1", shortUrl: "https://qr-anvil.com/r/old" },
          { name: "قائمة", destinationUrl: rows[2].content, shortUrl: "https://qr-anvil.com/r/ar" },
          { name: "", destinationUrl: "https://example.com/3", shortUrl: "https://qr-anvil.com/r/no-name" },
          // The user changed the link of this one.
          { name: "Table 1", destinationUrl: "https://example.com/9", shortUrl: "https://qr-anvil.com/r/x" },
        ],
      }),
    );
    const account = await loadAccountCodes();
    expect(account.remaining).toBe(12);
    expect(account.links.get("Table 1")).toEqual(["https://example.com/1", "https://example.com/9"]);
    const { ready, undecided, entries } = getEditableState(rows, account);
    expect(ready.map(({ number }) => number)).toEqual([1, 3, 4]);
    expect(undecided.map(({ number }) => number)).toEqual([2]);
    expect(entries.map(({ data }) => data)).toEqual([
      "https://qr-anvil.com/r/old",
      "https://qr-anvil.com/r/ar",
      "https://qr-anvil.com/r/no-name",
    ]);
  });

  it("tells the cause of a failure", async () => {
    fetchMock.mockReturnValueOnce(answer(401)).mockReturnValueOnce(answer(200, { codes: 1 }));
    await expect(loadAccountCodes()).rejects.toMatchObject({ status: 401 });
    await expect(loadAccountCodes()).rejects.toMatchObject({ status: 500 });
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(loadAccountCodes()).rejects.toMatchObject({ status: null });
  });
});

describe("getEditableState", () => {
  it("keeps texts and short links of this site as normal codes", () => {
    const { rows } = readList("A\tSN-1\nB\thttps://example.com/b\nC\thttps://example.com", {
      texts: ["SN-1"],
    });
    // A code that opens its own short link never ends.
    rows[1].content = `${SITE_URL}/r/abc`;
    const { normal, waiting, entries } = getEditableState(rows, getAccount());
    expect(waiting.map(({ name }) => name)).toEqual(["C"]);
    expect(normal.map(({ name }) => name)).toEqual(["A", "B"]);
    expect(entries.map(({ data }) => data)).toEqual(["SN-1", `${SITE_URL}/r/abc`]);
  });
});

describe("rows with the name of another code", () => {
  const { rows } = readList("Locker 5\texample.com/new\nLocker 6\texample.com/6\n\texample.com/7");
  const account = getAccount(
    ["Locker 5", "https://example.com/newest"],
    ["Locker 5", "https://example.com/old"],
    ["", "https://example.com/other"],
  );
  const names = (list: { name: string }[]) => list.map(({ name }) => name);

  it("have no code before the user chooses", () => {
    const state = getEditableState(rows, account);
    expect(names(state.undecided)).toEqual(["Locker 5"]);
    expect(names(state.waiting)).toEqual(["Locker 6", ""]);
    expect(state.ready).toEqual([]);
    expect(state.entries).toEqual([]);
    expect(state.sameNames).toMatchObject([
      { row: rows[0], present: { content: "https://example.com/newest" }, count: 2, choice: null },
    ]);
  });

  it("use the newest code of the account, with its link", () => {
    const state = getEditableState(rows, account, { [rows[0].key]: "present" });
    expect(names(state.ready)).toEqual(["Locker 5"]);
    expect(state.undecided).toEqual([]);
    expect(state.entries).toMatchObject([
      { row: { name: "Locker 5", content: "https://example.com/newest" }, data: "https://qr-anvil.com/r/1" },
    ]);
    // The check before a file knows this code.
    expect(checkEntries(state.entries, account.shortLinks).lost).toEqual([]);
    const { lost } = checkEntries(state.entries, new Map());
    expect(getRowRanges(rows, lost)).toEqual(["1"]);
  });

  it("wait for a new code when the user wants one", () => {
    const choices = { [rows[0].key]: "new" } as const;
    const state = getEditableState(rows, account, choices);
    expect(names(state.waiting)).toEqual(["Locker 5", "Locker 6", ""]);
    expect(state.entries).toEqual([]);
    const later = getAccount(["Locker 5", "https://example.com/new"], ["Locker 5", "https://example.com/old"]);
    expect(getEditableState(rows, later, choices)).toMatchObject({ ready: [rows[0]], sameNames: [] });
  });

  it("are not two rows of the same list", () => {
    const list = readList("Lobby\texample.com/a\nLobby\texample.com/b").rows;
    const state = getEditableState(list, getAccount(["Lobby", "https://example.com/a"]));
    expect(state).toMatchObject({ ready: [list[0]], waiting: [list[1]], sameNames: [] });
  });
});

describe("createCodes", () => {
  it("makes each code one time, with 3 requests at most at the same time", async () => {
    const rows = getRows(20);
    let open = 0;
    let most = 0;
    const created: string[] = [];
    const result = await createCodes(
      rows,
      async (row) => {
        most = Math.max(most, ++open);
        await new Promise((done) => setTimeout(done, row.number % 3));
        open--;
        return `short-${row.number}`;
      },
      (row, shortLink) => created.push(`${row.name}=${shortLink}`),
      () => false,
    );
    expect(result).toEqual({ stop: null, refused: [] });
    expect(most).toBe(3);
    expect(created.sort()).toEqual(rows.map(({ name, number }) => `${name}=short-${number}`).sort());
  });

  it.each([
    [429, "busy"],
    [401, "signed-out"],
    [null, "offline"],
    [503, "server"],
  ])("stops at status %s, and the rows before it stay", async (status, stop) => {
    const rows = getRows(20);
    const created: number[] = [];
    const tried: number[] = [];
    const result = await createCodes(
      rows,
      async ({ number }) => {
        tried.push(number);
        if (number > 7) throw new ApiError(status);
        return "short";
      },
      ({ number }) => created.push(number),
      () => false,
    );
    expect(result.stop).toBe(stop);
    expect(created.sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    // The other two lanes can have one row each.
    expect(tried.length).toBeLessThanOrEqual(10);
  });

  it("goes on after a row that the server refuses", async () => {
    const rows = getRows(5);
    const created: number[] = [];
    const result = await createCodes(
      rows,
      async ({ number }) => {
        if (number === 2) throw new ApiError(400);
        return "short";
      },
      ({ number }) => created.push(number),
      () => false,
    );
    expect(result).toEqual({ stop: null, refused: [rows[1].key] });
    expect(created).toHaveLength(4);
  });

  it("stops when the user leaves", async () => {
    const created: number[] = [];
    await createCodes(getRows(9), async () => "short", ({ number }) => created.push(number), () => created.length >= 3);
    expect(created.length).toBeLessThanOrEqual(5);
  });
});

describe("createRowCode", () => {
  const [row] = getRows(1);

  it("sends the name and a design that the server accepts", async () => {
    fetchMock
      .mockReturnValueOnce(answer(201, { reservationId: "res-1" }))
      .mockReturnValueOnce(answer(201, { id: "code-1", qrData: "https://qr-anvil.com/r/abc" }));
    await expect(createRowCode(row, DESIGN, new Map())).resolves.toBe("https://qr-anvil.com/r/abc");
    const body = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
    expect(trackedActivationSchema.parse(body)).toMatchObject({
      name: "Row 1",
      type: "URL",
      content: "https://example.com/1",
      foregroundColor: "#1d4ed8",
      errorCorrection: "M",
      isDirect: false,
    });
  });

  it("saves the high error correction for a code with a logo", async () => {
    fetchMock
      .mockReturnValueOnce(answer(201, { reservationId: "res-1" }))
      .mockReturnValueOnce(answer(201, { id: "code-1", qrData: "https://qr-anvil.com/r/abc" }));
    const logo = { image: "data:image/png;base64,iVBORw0KGgo=", width: 1, height: 1 };
    await createRowCode(row, { ...DESIGN, logo }, new Map());
    const body = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
    expect(body).toMatchObject({ errorCorrection: "H", logoUrl: logo.image });
  });

  it("uses the same reservation when the answer of the first try is lost", async () => {
    const reservations = new Map<string, Reservation>();
    fetchMock
      .mockReturnValueOnce(answer(201, { reservationId: "res-1" }))
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockReturnValueOnce(answer(201, { id: "code-1", qrData: "https://qr-anvil.com/r/abc" }));
    await expect(createRowCode(row, DESIGN, reservations)).rejects.toMatchObject({ status: null });
    await expect(createRowCode(row, DESIGN, reservations)).resolves.toContain("/r/abc");
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "/api/qr/reservations",
      "/api/qr/reservations/res-1/activate",
      "/api/qr/reservations/res-1/activate",
    ]);
    expect(reservations.size).toBe(0);
  });
});

describe("runAlone", () => {
  it("lets one tab wait for the other", async () => {
    // The browser has one line of waiting work for each name.
    const waiting = new Map<string, Promise<unknown>>();
    vi.stubGlobal("navigator", {
      locks: {
        request(name: string, work: () => Promise<void>) {
          const result = (waiting.get(name) ?? Promise.resolve()).then(work);
          waiting.set(name, result);
          return result;
        },
      },
    });
    const steps: string[] = [];
    const getWork = (tab: string) => async () => {
      steps.push(`${tab} starts`);
      await new Promise((done) => setTimeout(done, 5));
      steps.push(`${tab} ends`);
    };
    await Promise.all([runAlone(getWork("tab 1")), runAlone(getWork("tab 2"))]);
    expect(steps).toEqual(["tab 1 starts", "tab 1 ends", "tab 2 starts", "tab 2 ends"]);
  });

  it("works in a browser without locks", async () => {
    vi.stubGlobal("navigator", {});
    const work = vi.fn(async () => {});
    await runAlone(work);
    expect(work).toHaveBeenCalledOnce();
  });
});

describe("getRowRanges", () => {
  it("joins the rows that follow each other in the list", () => {
    const { rows } = readList("Name\tLink\nA\ta.com/1\nB\ta.com/2\n\nC\ta.com/3\nD\ta.com/4\nE\ta.com/5");
    expect(rows.map(({ number }) => number)).toEqual([2, 3, 5, 6, 7]);
    expect(getRowRanges(rows, rows)).toEqual(["2–7"]);
    expect(getRowRanges(rows, [rows[0], rows[1], rows[2], rows[4]])).toEqual(["2–5", "7"]);
    expect(getRowRanges(rows, [])).toEqual([]);
  });
});

describe("the list that waits for the sign-in", () => {
  const work: BulkWork = { ...EMPTY_WORK, text: "A\thttps://example.com", isEditable: true, copies: 3 };
  const now = Date.now();

  it("comes back one time after the sign-in", () => {
    const storage = memoryStorage();
    saveBulkDraft(storage, work, null, now);
    expect(takeBulkDraft(storage, "user-1", now)).toEqual(work);
    expect(takeBulkDraft(storage, "user-1", now)).toBeNull();
  });

  it("keeps the answer about the columns, and the texts that the user accepted", () => {
    const storage = memoryStorage();
    const answer = { separator: "comma", contentColumn: 1, cellsAfter: "all" } as const;
    const choices = { answer, texts: ["garden"], nameColumn: 0 };
    saveBulkDraft(storage, { ...work, choices }, null, now);
    expect(takeBulkDraft(storage, null, now)).toEqual({ ...work, choices });
  });

  it("is saved when the page goes away, and removed at a sign-out", () => {
    const storage = memoryStorage();
    const last = { work, userId: "user-1", isSigningOut: false, isDraftWaiting: false };
    leaveBulkWork(storage, last);
    expect(takeBulkDraft(storage, "user-1")).toEqual(work);
    leaveBulkWork(storage, last);
    // The empty page of the same user must not replace the list that waits.
    leaveBulkWork(storage, { ...last, work: EMPTY_WORK, userId: undefined, isDraftWaiting: true });
    expect(storage.data.size).toBe(1);
    leaveBulkWork(storage, { ...last, userId: undefined, isSigningOut: true });
    expect(storage.data.size).toBe(0);
  });

  it("comes back only for the same user", () => {
    const storage = memoryStorage();
    saveBulkDraft(storage, work, "user-1", now);
    expect(takeBulkDraft(storage, undefined, now)).toBe("wait");
    expect(takeBulkDraft(storage, null, now)).toBe("wait");
    expect(takeBulkDraft(storage, "user-1", now)).toEqual(work);
    saveBulkDraft(storage, work, "user-1", now);
    expect(takeBulkDraft(storage, "user-2", now)).toBeNull();
    expect(storage.data.size).toBe(0);
  });

  it("does not keep an empty list, and removes an old or a wrong draft", () => {
    const storage = memoryStorage();
    saveBulkDraft(storage, work, null, now);
    saveBulkDraft(storage, { ...work, text: " " }, null, now);
    expect(storage.data.size).toBe(0);
    saveBulkDraft(storage, work, null, now - BULK_DRAFT_MAX_AGE_MS - 1);
    expect(takeBulkDraft(storage, null, now)).toBeNull();
    storage.setItem(BULK_DRAFT_KEY, '{"savedAt":1}');
    expect(takeBulkDraft(storage, null, now)).toBeNull();
    const wrong = { savedAt: now, owner: null, work: { ...work, color: "url(x)" } };
    storage.setItem(BULK_DRAFT_KEY, JSON.stringify(wrong));
    expect(takeBulkDraft(storage, null, now)).toBeNull();
  });
});
