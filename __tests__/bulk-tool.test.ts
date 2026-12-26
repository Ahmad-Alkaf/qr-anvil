import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BulkTool } from "@/components/bulk/bulk-tool";
import { forgetWorkEverywhere } from "@/lib/ar/sign-out-signal";
import type { makeZip } from "@/lib/bulk/code-files";
import { BULK_DRAFT_KEY } from "@/lib/bulk/draft";
import type { makeSheetPdf } from "@/lib/bulk/sheet-pdf";
import type { BulkText } from "@/lib/bulk/text";
import { AR_TEXT } from "@/lib/bulk/text-ar";
import { EN_TEXT } from "@/lib/bulk/text-en";
import { memoryStorage } from "./helpers/memory-storage";
import { openPage, type FakePage } from "./helpers/react-page";

const mocks = vi.hoisted(() => ({
  auth: { isLoaded: true, userId: null as string | null },
  makeZip: vi.fn(),
  makeSheetPdf: vi.fn(),
  download: vi.fn(),
}));
vi.mock("@clerk/nextjs", () => ({ useAuth: () => mocks.auth }));
vi.mock("next/link", () => ({ default: "a" }));
vi.mock("@/components/bulk/sheet-preview", () => ({ SheetPreview: () => null }));
vi.mock("@/lib/background-request", () => ({
  postInBackground: () => ({ keepalive: true, done: Promise.resolve() }),
  downloadCancelsRequests: () => false,
  waitAtMost: () => Promise.resolve(),
}));
vi.mock("@/lib/bulk/sheet-pdf", () => ({ makeSheetPdf: mocks.makeSheetPdf }));
vi.mock("@/lib/qr-export", () => ({ downloadBlob: mocks.download }));
vi.mock("@/lib/bulk/code-files", async (load) => ({
  ...(await load<typeof import("@/lib/bulk/code-files")>()),
  makeZip: mocks.makeZip,
}));

const LINKS = ["Table 1\thttps://example.com/1", "Table 2\thttps://example.com/2", "Table 3\thttps://example.com/3"];

/** The codes that the server has for the user. */
let accountCodes: { name: string; destinationUrl: string; shortUrl: string }[] = [];
let isServerDown = false;
const getAccountCode = (row: string, index: number) => {
  const [name, destinationUrl] = row.split("\t");
  return { name, destinationUrl, shortUrl: `https://qr-anvil.com/r/code${index + 1}` };
};

beforeEach(() => {
  mocks.auth = { isLoaded: true, userId: null };
  mocks.makeZip.mockResolvedValue(new Blob());
  mocks.makeSheetPdf.mockResolvedValue(new Blob());
  accountCodes = [];
  isServerDown = false;
  vi.stubGlobal("fetch", async () =>
    isServerDown
      ? new Response("{}", { status: 503 })
      : new Response(JSON.stringify({ remaining: 30, codes: accountCodes })),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const openTool = (text: BulkText = EN_TEXT, storage = memoryStorage()) =>
  openPage(() => createElement(BulkTool, { text }), storage);

/** The user types, or changes a part of the list. */
async function enter(page: FakePage, list: string) {
  const field = page.byId("bulk-list");
  await page.fire(field, "onChange", { target: { value: list } });
}

const getList = (page: FakePage) => page.byId("bulk-list").props.value;

/** The rows with the label "Tracked". */
const getReadyRows = (page: FakePage, text: BulkText) => page.all("li", text.rows.ready).length;

async function openFile(page: FakePage, content: string) {
  const input = page.fields({ type: "file", "aria-label": EN_TEXT.list.openFile })[0];
  await page.fire(input, "onChange", {
    currentTarget: { files: [new File([content], "list.csv")], value: "list.csv" },
  });
}

/** The name and the content of each code that the page gave to the file. */
const getFileCodes = (make: typeof mocks.makeZip | typeof mocks.makeSheetPdf, call = 0) =>
  (make.mock.calls[call] as Parameters<typeof makeZip | typeof makeSheetPdf>)[0].map(
    ({ row, data }) => `${row.name}: ${data}`,
  );

describe("a list with more than one meaning", () => {
  const DATES = "Laptop,https://example.com/a,12/05/2026\nScreen,https://example.com/b,13/05/2026";
  const TWO_MEANINGS = "Table 1,https://example.com/menu,5\nTable 2,https://example.com/menu,6";

  it.each([["English", EN_TEXT], ["Arabic", AR_TEXT]])("waits for the answer, in %s", async (_, text) => {
    const page = await openTool(text);
    await enter(page, TWO_MEANINGS);
    expect(page.has(text.question.link)).toBe(true);
    // The two complete addresses are there, and no code.
    expect(page.has("https://example.com/menu,5")).toBe(true);
    expect(page.has(text.files.needAnswer)).toBe(true);
    for (const label of [text.files.zip, text.files.sheet]) {
      const button = page.find("button", label);
      expect(button.props.disabled).toBe(true);
      await page.fire(button, "onClick");
    }
    expect(mocks.makeZip).not.toHaveBeenCalled();
    expect(mocks.makeSheetPdf).not.toHaveBeenCalled();

    const choices = page.fields({ name: "bulk-question" });
    const answers = choices.map((choice) => choice.parentNode!.textContent);
    const short = answers.findIndex((answer) => !answer.includes("menu,5"));
    await page.fire(choices[short], "onChange");
    expect(page.has(text.files.needAnswer)).toBe(false);
    await page.fire(page.find("button", text.files.zip), "onClick");
    expect(getFileCodes(mocks.makeZip)).toEqual([
      "Table 1: https://example.com/menu",
      "Table 2: https://example.com/menu",
    ]);

    // The user can still give the other answer.
    await page.fire(choices[1 - short], "onChange");
    await page.fire(page.find("button", text.files.sheet), "onClick");
    expect(getFileCodes(mocks.makeSheetPdf)).toEqual([
      "Table 1: https://example.com/menu,5",
      "Table 2: https://example.com/menu,6",
    ]);
  });

  it("does not ask when the next column is a date", async () => {
    const page = await openTool();
    await enter(page, DATES);
    expect(page.has(EN_TEXT.question.link)).toBe(false);
    await page.fire(page.find("button", EN_TEXT.files.zip), "onClick");
    expect(getFileCodes(mocks.makeZip)).toEqual([
      "Laptop: https://example.com/a",
      "Screen: https://example.com/b",
    ]);
  });
});

describe("texts in a list of links", () => {
  it("are not in a file before the user accepts them", async () => {
    const page = await openTool();
    await enter(page, [...LINKS, "Garden\tgarden", "Bar\thtps://example.com/bar"].join("\n"));
    expect(page.has("3 links are ready")).toBe(true);
    expect(page.has("This is a text, not a link.")).toBe(true);
    expect(page.has("This link has a typing error.")).toBe(true);
    await page.fire(page.find("button", EN_TEXT.files.zip), "onClick");
    expect(getFileCodes(mocks.makeZip)).toHaveLength(3);

    await page.fire(page.find("button", "Use these 2 rows as texts"), "onClick");
    expect(page.has("3 links and 2 texts are ready")).toBe(true);
    await page.fire(page.find("button", EN_TEXT.files.zip), "onClick");
    expect(getFileCodes(mocks.makeZip, 1).slice(3)).toEqual(["Garden: garden", "Bar: htps://example.com/bar"]);
  });

  it("need no question when the list has only texts", async () => {
    const page = await openTool();
    await enter(page, "SN-1001\nSN-1002\nSN-1003");
    expect(page.has("3 texts are ready")).toBe(true);
    await page.fire(page.find("button", EN_TEXT.files.sheet), "onClick");
    expect(getFileCodes(mocks.makeSheetPdf)).toEqual([": SN-1001", ": SN-1002", ": SN-1003"]);
  });
});

describe("the choices for the columns", () => {
  const LIST = "Item\tFirst\tSecond\nA\thttps://example.com/a1\thttps://example.com/a2\nB\thttps://example.com/b1\thttps://example.com/b2";
  const OTHER = "X\thttps://example.com/x1\thttps://example.com/x2\nY\thttps://example.com/y1\thttps://example.com/y2";
  const getChoices = (page: FakePage) => {
    // The draft has all choices, also the ones that the page does not show.
    return page.leave().then(() => JSON.parse(page.storage.data.get(BULK_DRAFT_KEY)!).work.choices);
  };

  async function openWithChoice() {
    const page = await openTool();
    await enter(page, LIST);
    const select = page.find("select", "First");
    await page.fire(select, "onChange", { target: { value: "1" }, currentTarget: { value: "1" } });
    expect(Object.keys(await getChoices(page))).not.toEqual([]);
    return page;
  }

  it("stay after a small edit", async () => {
    const page = await openWithChoice();
    const before = await getChoices(page);
    await enter(page, LIST.replace("a1", "a11"));
    expect(await getChoices(page)).toEqual(before);
  });

  it("go away with another list", async () => {
    const page = await openWithChoice();
    await enter(page, OTHER);
    expect(await getChoices(page)).toEqual({});
  });

  it("go away after a paste over the full list, also with the same rows in it", async () => {
    const page = await openWithChoice();
    // The browser gives the two events together, so nothing waits here.
    const next = `${LIST}\nC\thttps://example.com/c1\thttps://example.com/c2`;
    const paste = page.byId("bulk-list").props.onPaste as (event: object) => void;
    paste({
      currentTarget: { selectionStart: 0, selectionEnd: LIST.length },
      clipboardData: { getData: () => next },
    });
    await enter(page, next);
    expect(await getChoices(page)).toEqual({});
  });

  it("go away after a long paste, and the user can undo it", async () => {
    const page = await openWithChoice();
    const next = Array.from({ length: 200 }, (_, i) => `Room ${i}\thttps://example.com/${i}`);
    const preventDefault = vi.fn();
    const paste = (selectionEnd: number) =>
      page.fire(page.byId("bulk-list"), "onPaste", {
        preventDefault,
        currentTarget: { selectionStart: 0, selectionEnd },
        clipboardData: { getData: () => next.join("\r\n") },
      });
    // In front of the other rows, the browser inserts it.
    await paste(0);
    expect(preventDefault).not.toHaveBeenCalled();
    await paste(LIST.length);
    expect(preventDefault).toHaveBeenCalledOnce();
    expect(getList(page)).toBe(next.join("\n"));
    expect(page.has("200 links are ready")).toBe(true);
    expect(await getChoices(page)).toEqual({});
    await page.fire(page.find("button", EN_TEXT.list.undo), "onClick");
    expect(getList(page)).toBe(LIST);
  });

  it("go away with a new file", async () => {
    const page = await openWithChoice();
    await openFile(page, LIST);
    expect(page.has("list.csv")).toBe(true);
    expect(await getChoices(page)).toEqual({});
  });

  it("go away with an example", async () => {
    const page = await openWithChoice();
    await page.fire(page.find("button", EN_TEXT.list.clear), "onClick");
    await page.fire(page.find("button", EN_TEXT.list.example), "onClick");
    expect(getList(page)).toBe(EN_TEXT.list.exampleRows);
    expect(await getChoices(page)).toEqual({});
  });
});

describe("a sign-out", () => {
  const texts: [string, BulkText][] = [["English", EN_TEXT], ["Arabic", AR_TEXT]];

  async function openSignedIn(text: BulkText) {
    mocks.auth = { isLoaded: true, userId: "user-1" };
    accountCodes = LINKS.slice(0, 2).map(getAccountCode);
    const page = await openTool(text);
    await enter(page, LINKS.join("\n"));
    await page.fire(page.fields({ name: "bulk-mode" })[1], "onChange");
    expect(getReadyRows(page, text)).toBe(2);
    return page;
  }

  it.each(texts)("in another tab removes the list and the draft, in %s", async (_, text) => {
    const page = await openSignedIn(text);
    mocks.auth = { isLoaded: true, userId: null };
    await page.render();
    expect(getList(page)).toBe("");
    expect(page.has("example.com/1")).toBe(false);
    expect(getReadyRows(page, text)).toBe(0);
    expect(page.has(text.list.removed)).toBe(true);
    await page.leave();
    expect(page.storage.data.size).toBe(0);
  });

  it("on an Arabic page removes the list before the answer of Clerk", async () => {
    const page = await openSignedIn(EN_TEXT);
    forgetWorkEverywhere(null);
    await vi.waitFor(async () => {
      await page.settle();
      expect(getList(page)).toBe("");
    });
    expect(page.has(EN_TEXT.list.removed)).toBe(true);
  });

  it("does not bring the list back with the undo button", async () => {
    const page = await openSignedIn(EN_TEXT);
    await page.fire(page.find("button", EN_TEXT.list.clear), "onClick");
    expect(page.has(EN_TEXT.list.undo)).toBe(true);
    mocks.auth = { isLoaded: true, userId: "user-2" };
    await page.render();
    expect(page.has(EN_TEXT.list.undo)).toBe(false);
  });

  it("on this page removes the draft", async () => {
    const page = await openSignedIn(EN_TEXT);
    await page.leave();
    expect(page.storage.data.has(BULK_DRAFT_KEY)).toBe(true);
    // Clerk is not loaded until the way to the next page ends.
    mocks.auth = { isLoaded: false, userId: null };
    await page.render();
    await page.leave();
    expect(page.storage.data.size).toBe(0);
  });

  it("stops the file that the page makes", async () => {
    const page = await openSignedIn(EN_TEXT);
    let signal: AbortSignal | undefined;
    mocks.makeZip.mockImplementation((...args: Parameters<typeof makeZip>) => {
      signal = args[5];
      return new Promise((_, stop) => signal!.addEventListener("abort", () => stop(signal!.reason)));
    });
    await page.fire(page.find("button", EN_TEXT.files.zip), "onClick");
    expect(signal!.aborted).toBe(false);
    mocks.auth = { isLoaded: true, userId: null };
    await page.render();
    expect(signal!.aborted).toBe(true);
    expect(mocks.download).not.toHaveBeenCalled();
  });

  it("is not a sign-in: the list stays", async () => {
    const page = await openTool();
    await enter(page, LINKS.join("\n"));
    mocks.auth = { isLoaded: true, userId: "user-1" };
    await page.render();
    expect(getList(page)).toBe(LINKS.join("\n"));
    expect(page.has(EN_TEXT.list.removed)).toBe(false);
  });
});

describe("Tracked codes in a file", () => {
  async function openTracked() {
    mocks.auth = { isLoaded: true, userId: "user-1" };
    accountCodes = LINKS.map(getAccountCode);
    const page = await openTool();
    await enter(page, LINKS.join("\n"));
    await page.fire(page.fields({ name: "bulk-mode" })[1], "onChange");
    return page;
  }

  it("have the short link", async () => {
    const page = await openTracked();
    await page.fire(page.find("button", EN_TEXT.files.zip), "onClick");
    expect(getFileCodes(mocks.makeZip)).toEqual([1, 2, 3].map((n) => `Table ${n}: https://qr-anvil.com/r/code${n}`));
    expect(mocks.download).toHaveBeenCalledOnce();
  });

  it("are not used after the user deleted them", async () => {
    const page = await openTracked();
    accountCodes = accountCodes.filter(({ name }) => name !== "Table 2");
    await page.fire(page.find("button", EN_TEXT.files.zip), "onClick");
    expect(mocks.makeZip).not.toHaveBeenCalled();
    expect(mocks.download).not.toHaveBeenCalled();
    expect(page.has(EN_TEXT.files.lostRows)).toBe(true);
    // The page knows it now, so the next file has the other two.
    await page.fire(page.find("button", EN_TEXT.files.zip), "onClick");
    expect(getFileCodes(mocks.makeZip)).toEqual([1, 3].map((n) => `Table ${n}: https://qr-anvil.com/r/code${n}`));
  });

  it("make no file when the server does not answer", async () => {
    const page = await openTracked();
    isServerDown = true;
    await page.fire(page.find("button", EN_TEXT.files.sheet), "onClick");
    expect(mocks.makeSheetPdf).not.toHaveBeenCalled();
    expect(page.has(EN_TEXT.files.stopped["not-checked"])).toBe(true);
  });
});

describe("a file that takes some time", () => {
  async function openWorking() {
    const page = await openTool();
    await enter(page, LINKS.join("\n"));
    mocks.makeZip.mockImplementation(
      (...args: Parameters<typeof makeZip>) =>
        new Promise((_, stop) => args[5]!.addEventListener("abort", () => stop(args[5]!.reason))),
    );
    await page.fire(page.find("button", EN_TEXT.files.zip), "onClick");
    return page;
  }

  it("stops with a message when the list changes", async () => {
    const page = await openWorking();
    await enter(page, [...LINKS, "Table 4\thttps://example.com/4"].join("\n"));
    expect(page.has(EN_TEXT.files.stopped.changed)).toBe(true);
    expect(mocks.download).not.toHaveBeenCalled();
  });

  it("stops when the user wants it", async () => {
    const page = await openWorking();
    await page.fire(page.find("button", EN_TEXT.files.cancel), "onClick");
    expect(page.has(EN_TEXT.files.stopped.canceled)).toBe(true);
    expect(mocks.download).not.toHaveBeenCalled();
    mocks.makeZip.mockResolvedValue(new Blob());
    await page.fire(page.find("button", EN_TEXT.files.zip), "onClick");
    expect(mocks.download).toHaveBeenCalledOnce();
  });
});

describe("the color", () => {
  it("has its warning outside the closed box", async () => {
    const page = await openTool();
    await page.fire(page.byId("bulk-color"), "onChange", { target: { value: "#ffee00" } });
    const warning = page.find("p", EN_TEXT.design.colorProblem["low-contrast"]);
    for (let node = warning.parentNode; node; node = node.parentNode) {
      expect(node.nodeName).not.toBe("DETAILS");
    }
  });
});
