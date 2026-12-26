import { act, createElement } from "react";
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
import { parseHtml } from "./helpers/html";
import { closePages, openPage, type FakePage } from "./helpers/react-page";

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
afterEach(async () => {
  await closePages();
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

describe("a list with columns", () => {
  const LIST = "Device name\tRoom\tHelp page\nPrinter 1\t1.01\thttps://example.com/1\nPrinter 2\t1.02\thttps://example.com/2";
  const isClosed = (node: FakePage["find"] extends (...args: never) => infer N ? N : never) => {
    for (let parent = node.parentNode; parent; parent = parent.parentNode) {
      if (parent.nodeName === "DETAILS") return true;
    }
    return false;
  };

  it.each([["English", EN_TEXT], ["Arabic", AR_TEXT]])("shows its name and its link, in %s", async (_, text) => {
    const page = await openTool(text);
    await enter(page, LIST);
    const labels = ["bulk-name-column", "bulk-content-column"].map((id) => page.byId(id).parentNode!);
    expect(labels.map(isClosed)).toEqual([false, false]);
    expect(labels[0].textContent).toContain(text.report.nameOnLabel);
    expect(labels[0].textContent).toContain(`${text.report.row(2)}: Printer 1`);
    expect(labels[1].textContent).toContain(text.report.codeOpens);
    expect(labels[1].textContent).toContain(`${text.report.row(2)}: https://example.com/1`);
    // Not one more time in the closed part.
    expect(page.all("select", /Printer|Room/)).toHaveLength(2);

    await page.fire(page.byId("bulk-name-column"), "onChange", { target: { value: "1" } });
    await page.fire(page.find("button", text.files.zip), "onClick");
    expect(getFileCodes(mocks.makeZip)).toEqual(["1.01: https://example.com/1", "1.02: https://example.com/2"]);
  });

  it.each([["English", EN_TEXT], ["Arabic", AR_TEXT]])("has one line for two columns, in %s", async (_, text) => {
    const page = await openTool(text);
    await enter(page, LINKS.join("\n"));
    const { nameOnLabel, codeOpens, codeShows, change } = text.report;
    const getLine = () => page.find("summary", nameOnLabel).textContent;
    expect(getLine()).toBe(`${nameOnLabel}: Table 1${codeOpens}: https://example.com/1${change}`);
    // The fields are only there, behind the word "Change".
    const box = page.find("summary", nameOnLabel).parentNode;
    expect(box?.nodeName).toBe("DETAILS");
    expect(page.all("select", /Table 1/)).toHaveLength(2);
    expect(box?.textContent).toContain(page.byId("bulk-name-column").textContent);

    // Nothing in this list tells that the names are in the second column.
    await enter(page, "1001\tPrinter\n1002\tScanner");
    expect(getLine()).toBe(`${nameOnLabel}: 1001${codeShows}: Printer${change}`);
    await page.fire(page.byId("bulk-content-column"), "onChange", { target: { value: "0" } });
    expect(getLine()).toBe(`${nameOnLabel}: Printer${codeShows}: 1001${change}`);
    // Also after a choice for the name.
    await page.fire(page.byId("bulk-name-column"), "onChange", { target: { value: "1" } });
    await page.fire(page.byId("bulk-content-column"), "onChange", { target: { value: "1" } });
    expect(getLine()).toBe(`${nameOnLabel}: 1001${codeShows}: Printer${change}`);
    await page.fire(page.byId("bulk-content-column"), "onChange", { target: { value: "0" } });
    await page.fire(page.find("button", text.files.zip), "onClick");
    expect(getFileCodes(mocks.makeZip)).toEqual(["Printer: 1001", "Scanner: 1002"]);
  });

  it("shows the end of a long content", async () => {
    const page = await openTool();
    const link = `https://example.com/${"a".repeat(80)}`;
    await enter(page, `A\t${link}/end-of-the-link`);
    expect(page.find("summary", EN_TEXT.report.nameOnLabel).textContent).toMatch(/: https:\/\/example\.com\/a+…a+\/end-of-the-linkChange$/);
  });

  it("has no line without columns, or without a code", async () => {
    const page = await openTool();
    for (const list of ["https://example.com/1\nhttps://example.com/2", "Name\tLink\nCup\tSN-1"]) {
      await enter(page, list);
      expect(page.all("summary", EN_TEXT.report.nameOnLabel)).toHaveLength(0);
    }
    expect(isClosed(page.byId("bulk-content-column"))).toBe(true);
  });

  it("makes no file of the earlier list when the user is faster than the page", async () => {
    const page = await openTool();
    await enter(page, LINKS[0]);
    const { flushSync } = await import("react-dom");
    const field = page.byId("bulk-list");
    const change = field.props.onChange as (event: object) => void;
    await act(async () => {
      flushSync(() => change({ target: { value: LINKS[1] }, currentTarget: field }));
      // The list has the new text, and the page still shows the earlier codes.
      expect(getList(page)).toBe(LINKS[1]);
      for (const label of [EN_TEXT.files.zip, EN_TEXT.files.sheet]) {
        const { disabled, onClick } = page.find("button", label).props;
        expect(disabled).toBe(false);
        (onClick as () => void)();
      }
    });
    await page.settle();
    expect(mocks.makeZip).not.toHaveBeenCalled();
    expect(mocks.makeSheetPdf).not.toHaveBeenCalled();
    await page.fire(page.find("button", EN_TEXT.files.zip), "onClick");
    expect(getFileCodes(mocks.makeZip)).toEqual(["Table 2: https://example.com/2"]);
  });

  it("reads the first row again after the user deleted the heading", async () => {
    const page = await openTool();
    await enter(page, "Asset\tShelf\nPrinter\tA-1\nScanner\tA-2");
    expect(page.has("3 texts are ready")).toBe(true);
    await page.fire(page.fields({ type: "checkbox" }).find(({ parentNode }) => parentNode!.textContent.includes("Asset"))!, "onChange", { target: { checked: true } });
    expect(page.has("2 texts are ready")).toBe(true);
    await enter(page, "Printer\tA-1\nScanner\tA-2");
    expect(page.has("2 texts are ready")).toBe(true);
  });

  it("asks with the headings of the columns, and then shows the answer", async () => {
    const page = await openTool();
    await enter(page, "Name\tWebsite\tMenu\nCafe\thttps://example.com/c\thttps://example.com/menu");
    expect(page.has("1 link is ready")).toBe(false);
    expect(isClosed(page.byId("bulk-name-column"))).toBe(true);
    expect(page.has(EN_TEXT.question.noAnswer)).toBe(true);
    const answers = page.fields({ name: "bulk-question" }).map((field) => field.parentNode!.textContent);
    expect(answers[0]).toMatch(/^Websitehttps:\/\/example\.com\/c/);
    expect(answers[1]).toMatch(/^Menuhttps:\/\/example\.com\/menu/);
    await page.fire(page.fields({ name: "bulk-question" })[1], "onChange");
    expect(page.byId("bulk-content-column").parentNode!.textContent).toContain("Row 2: https://example.com/menu");
  });
});

describe("a paste with links behind the words", () => {
  const plain = "Item\tManual\r\nPump 1\tOpen\r\nPump 2\tOpen\r\n";
  const html = `<table>${[["Item", "Manual"], ["Pump 1", '<a href="https://example.com/1">Open</a>'], ["Pump 2", '<a href="https://example.com/2">Open</a>']]
    .map((cells) => `<tr>${cells.map((cell) => `<td>${cell}</td>`).join("")}</tr>`)
    .join("")}</table>`;
  const preventDefault = vi.fn();
  const getEvent = (start: number, end: number, data: Record<string, string>) => ({
    preventDefault,
    currentTarget: { selectionStart: start, selectionEnd: end },
    clipboardData: { getData: (type: string) => data[type] ?? "" },
  });
  const paste = (page: FakePage, ...change: Parameters<typeof getEvent>) =>
    page.fire(page.byId("bulk-list"), "onPaste", getEvent(...change));
  beforeEach(() => vi.stubGlobal("DOMParser", class { parseFromString = parseHtml; }));

  it("shows the links, and the user can undo it", async () => {
    const page = await openTool();
    await paste(page, 0, 0, { "text/plain": plain, "text/html": html });
    expect(preventDefault).toHaveBeenCalledOnce();
    expect(getList(page)).toBe("Item\tManual\nPump 1\thttps://example.com/1\nPump 2\thttps://example.com/2");
    expect(page.has("2 links are ready")).toBe(true);
    expect(page.has(EN_TEXT.list.linksShown)).toBe(true);
    await page.fire(page.find("button", EN_TEXT.list.undo), "onClick");
    expect(getList(page)).toBe(plain.replaceAll("\r\n", "\n"));
    // The same text in all codes is a warning.
    expect(page.has(EN_TEXT.report.sameText("Open"))).toBe(true);
    expect(page.has(EN_TEXT.list.restored)).toBe(true);
  });

  it("over the full list starts again, also when a row stays", async () => {
    const page = await openTool();
    await enter(page, "Item\tManual\nPump 1\thttps://example.com/1");
    await page.fire(page.byId("bulk-name-column"), "onChange", { target: { value: "-1" } });
    expect(page.byId("bulk-rows").textContent).toContain(EN_TEXT.rows.noName);
    await paste(page, 0, (getList(page) as string).length, { "text/plain": plain, "text/html": html });
    expect(page.byId("bulk-rows").textContent).not.toContain(EN_TEXT.rows.noName);
  });

  it("goes to its place in the list", async () => {
    const page = await openTool();
    await enter(page, "Bar\thttps://example.com/bar\n");
    const { length } = getList(page) as string;
    await paste(page, length, length, { "text/plain": "Pump 1\tOpen", "text/html": html.replace(/<tr>.*?Manual.*?<\/tr>|<tr><td>Pump 2.*?<\/tr>/g, "") });
    expect(getList(page)).toBe("Bar\thttps://example.com/bar\nPump 1\tOpen\thttps://example.com/1");
  });

  it.each([["short", 1], ["long", 3000]])("tells when the page cannot use them, in a %s list", async (_, count) => {
    const page = await openTool();
    preventDefault.mockClear();
    // The plain text has one more row than the HTML text.
    const text = `${"Pump 0\tOpen\n".repeat(count)}${plain}`;
    // The browser gives the two events together.
    if (count === 1) {
      const onPaste = page.byId("bulk-list").props.onPaste as (event: object) => void;
      onPaste(getEvent(0, 0, { "text/plain": text, "text/html": html }));
      await enter(page, text.replaceAll("\r\n", "\n"));
    } else await paste(page, 0, 0, { "text/plain": text, "text/html": html });
    expect(preventDefault).toHaveBeenCalledTimes(count === 1 ? 0 : 1);
    expect(getList(page)).toBe(text.replaceAll("\r\n", "\n"));
    expect(page.has(EN_TEXT.list.linksLost)).toBe(true);
    expect(page.has(EN_TEXT.list.linksShown)).toBe(false);
    // The next change comes later.
    await new Promise((resolve) => setTimeout(resolve, 5));
    await enter(page, LINKS.join("\n"));
    expect(page.has(EN_TEXT.list.linksLost)).toBe(false);
  });

  it("without hidden links is the work of the browser", async () => {
    const page = await openTool();
    preventDefault.mockClear();
    await paste(page, 0, 0, { "text/plain": "A\thttps://example.com/1", "text/html": '<table><tr><td>A</td><td><a href="https://example.com/1">https://example.com/1</a></td></tr></table>' });
    expect(preventDefault).not.toHaveBeenCalled();
    expect(getList(page)).toBe("");
  });
});

describe("the focus", () => {
  const getFocused = () => (document.activeElement as unknown as { textContent: string } | null)?.textContent;

  it("goes to the result when the user accepts texts", async () => {
    const page = await openTool();
    await enter(page, [...LINKS, "Garden\tgarden"].join("\n"));
    await page.fire(page.find("button", "Use this row as a text"), "onClick");
    expect(getFocused()).toContain("3 links and 1 text are ready");
  });

  it("goes to the message after an undo", async () => {
    const page = await openTool();
    await enter(page, LINKS.join("\n"));
    await page.fire(page.find("button", EN_TEXT.list.clear), "onClick");
    expect(page.has(EN_TEXT.list.cleared)).toBe(true);
    await page.fire(page.find("button", EN_TEXT.list.undo), "onClick");
    expect(getList(page)).toBe(LINKS.join("\n"));
    expect(getFocused()).toBe(EN_TEXT.list.restored);
  });
});

it("shows the parts of a phone number in their sequence", async () => {
  const page = await openTool(AR_TEXT);
  await enter(page, "مكتب 050 123 4567\thttps://example.com/1");
  expect(page.byId("bulk-rows").textContent).toContain("\u202d050 123 4567\u202c");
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
    // The user can be at another step.
    expect((document.activeElement as unknown as { textContent: string }).textContent).toBe(text.list.removed);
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

describe("rows with the name of another Tracked code", () => {
  const OLD = [["Table 2", "https://example.com/old", "old"], ["Table 1", "https://example.com/1", "one"]];

  async function openSameNames(text: BulkText = EN_TEXT) {
    mocks.auth = { isLoaded: true, userId: "user-1" };
    accountCodes = OLD.map(([name, destinationUrl, code]) => ({ name, destinationUrl, shortUrl: `https://qr-anvil.com/r/${code}` }));
    const page = await openTool(text);
    await enter(page, LINKS.slice(0, 2).join("\n"));
    await page.fire(page.fields({ name: "bulk-mode" })[1], "onChange");
    return page;
  }
  const getStates = (page: FakePage, text = EN_TEXT) =>
    page.byId("bulk-rows").childNodes.map(({ textContent }) =>
      Object.values(text.rows).find((state) => typeof state === "string" && textContent.endsWith(state)),
    );

  it.each([["English", EN_TEXT], ["Arabic", AR_TEXT]])("are not in a file without the choice, in %s", async (_, text) => {
    const page = await openSameNames(text);
    expect(page.has(text.editable.sameNames.title(1))).toBe(true);
    const row = page.find("li", text.editable.sameNames.inAccount).textContent;
    expect(row).toContain("https://example.com/2");
    expect(row).toContain("https://example.com/old");
    expect(page.has(text.editable.create(1))).toBe(false);
    expect(page.has(text.editable.allReady)).toBe(false);
    expect(page.has(text.editable.filesHaveOnly(1, 0, 1))).toBe(true);
    // One link to the dashboard is sufficient.
    expect(page.has(text.editable.sameNames.dashboard)).toBe(true);
    expect(page.has(text.editable.changeLater)).toBe(false);
    expect(getStates(page, text)).toEqual([text.rows.ready, text.rows.undecided]);
    await page.fire(page.find("button", text.files.zip), "onClick");
    expect(getFileCodes(mocks.makeZip)).toEqual(["Table 1: https://qr-anvil.com/r/one"]);
  });

  it("stop the files when no row is sure", async () => {
    const page = await openSameNames();
    await enter(page, LINKS[1]);
    expect(page.has(EN_TEXT.editable.filesNeedChoice)).toBe(true);
    expect(page.find("button", EN_TEXT.files.zip).props.disabled).toBe(true);
  });

  it("use the present code, with its link in the list of the files", async () => {
    const page = await openSameNames();
    await page.fire(page.fields({ name: "bulk-same-names" })[0], "onChange");
    expect(getStates(page)).toEqual([EN_TEXT.rows.ready, EN_TEXT.rows.ready]);
    expect(page.byId("bulk-rows").childNodes[1].textContent).toContain("https://example.com/old");
    await page.fire(page.find("button", EN_TEXT.files.sheet), "onClick");
    expect(getFileCodes(mocks.makeSheetPdf)).toEqual([
      "Table 1: https://qr-anvil.com/r/one",
      "Table 2: https://qr-anvil.com/r/old",
    ]);
    const [entries] = mocks.makeSheetPdf.mock.calls[0] as Parameters<typeof makeSheetPdf>;
    expect(entries[1].row.content).toBe("https://example.com/old");
  });

  it("wait for new codes when the user wants them, and the choice stays in the draft", async () => {
    const page = await openSameNames();
    await page.fire(page.fields({ name: "bulk-same-names" })[1], "onChange");
    expect(page.has(EN_TEXT.editable.create(1))).toBe(true);
    expect(getStates(page)).toEqual([EN_TEXT.rows.ready, EN_TEXT.rows.waiting]);
    // The button goes away while the page makes the codes.
    const status = page.find("button", EN_TEXT.editable.create(1)).parentNode!.childNodes.find(({ props }) => props["aria-live"]);
    await page.fire(page.find("button", EN_TEXT.editable.create(1)), "onClick");
    expect(document.activeElement).toBe(status);
    await page.leave();
    const next = await openTool(EN_TEXT, page.storage);
    expect(getStates(next)).toEqual([EN_TEXT.rows.ready, EN_TEXT.rows.waiting]);
    // Another link is another question.
    await enter(next, LINKS.slice(0, 2).join("\n").replace("com/2", "com/3"));
    expect(getStates(next)).toEqual([EN_TEXT.rows.ready, EN_TEXT.rows.undecided]);
  });
});

describe("a file that the page cannot make", () => {
  it.each([
    [Object.assign(new Error("Failed to load chunk /_next/static/chunks/1.js"), { name: "ChunkLoadError" }), "offline"],
    [new Error("The browser gives no canvas."), "failed"],
  ] as const)("has a message for its cause: %s", async (error, cause) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const page = await openTool();
    await enter(page, LINKS.join("\n"));
    mocks.makeSheetPdf.mockRejectedValueOnce(error);
    await page.fire(page.find("button", EN_TEXT.files.sheet), "onClick");
    expect(page.has(EN_TEXT.files.stopped[cause])).toBe(true);
  });

  it("tells that a file is empty, and the list stays", async () => {
    const page = await openTool();
    await enter(page, LINKS.join("\n"));
    for (const content of ["", "\r\n\r\n"]) {
      await openFile(page, content);
      expect(page.has(EN_TEXT.list.fileProblem.empty)).toBe(true);
      expect(getList(page)).toBe(LINKS.join("\n"));
    }
  });
});

describe("a file that takes some time", () => {
  async function startZip(page: FakePage) {
    mocks.makeZip.mockImplementation(
      (...args: Parameters<typeof makeZip>) =>
        new Promise((_, stop) => args[5]!.addEventListener("abort", () => stop(args[5]!.reason))),
    );
    await page.fire(page.find("button", EN_TEXT.files.zip), "onClick");
  }

  async function openWorking() {
    const page = await openTool();
    await enter(page, LINKS.join("\n"));
    await startZip(page);
    return page;
  }

  it("stops with a message when the list changes", async () => {
    const page = await openWorking();
    await enter(page, [...LINKS, "Table 4\thttps://example.com/4"].join("\n"));
    expect(page.has(EN_TEXT.files.stopped.changed)).toBe(true);
    expect(mocks.download).not.toHaveBeenCalled();
  });

  it("stops when the user makes another choice for the names", async () => {
    mocks.auth = { isLoaded: true, userId: "user-1" };
    accountCodes = [getAccountCode(LINKS[0], 0), { ...getAccountCode(LINKS[1], 1), destinationUrl: "https://example.com/old" }];
    const page = await openTool();
    await enter(page, LINKS.join("\n"));
    await page.fire(page.fields({ name: "bulk-mode" })[1], "onChange");
    await startZip(page);
    await page.fire(page.fields({ name: "bulk-same-names" })[0], "onChange");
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
    await page.fire(page.byId("bulk-color"), "onChange", { target: { value: "#ff9900" } });
    const warning = page.find("p", EN_TEXT.design.colorProblem["low-contrast"]);
    for (let node = warning.parentNode; node; node = node.parentNode) {
      expect(node.nodeName).not.toBe("DETAILS");
    }
  });

  it("stops the files when no reader can read it", async () => {
    const page = await openTool();
    await enter(page, LINKS.join("\n"));
    for (const [value, isReadable] of [["#ffffff", false], ["#ffff99", false], ["#ff9900", true]] as const) {
      await page.fire(page.byId("bulk-color"), "onChange", { target: { value } });
      expect(page.has(EN_TEXT.design.colorProblem.unreadable)).toBe(!isReadable);
      expect(page.has(EN_TEXT.files.needColor)).toBe(!isReadable);
      expect(page.find("button", EN_TEXT.files.zip).props.disabled).toBe(!isReadable);
      expect(page.find("button", EN_TEXT.files.sheet).props.disabled).toBe(!isReadable);
    }
  });
});
