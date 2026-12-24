import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getVisualPayload } from "@/lib/ar/api";
import { CodeFiles, type FileSource } from "@/lib/ar/code-files";
import { DEFAULT_DESIGN } from "@/lib/ar/draft";
import { downloadBlob, renderQRBlob } from "@/lib/qr-export";

vi.mock("@/lib/qr-export", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/qr-export")>()),
  renderQRBlob: vi.fn(async () => new Blob(["file"], { type: "image/png" })),
  downloadBlob: vi.fn(),
}));

const DATA = "https://example.com/menu";
const SOURCE: FileSource = {
  data: DATA,
  payload: {
    type: "URL",
    content: DATA,
    isDirect: true,
    ...getVisualPayload(DEFAULT_DESIGN, null),
  },
  type: "URL",
  design: DEFAULT_DESIGN,
  logo: null,
  isSignedIn: true,
};

const fetchMock = vi.fn<(url: string) => Promise<Response>>(async () =>
  Response.json({ saved: true }),
);
const urls = () => fetchMock.mock.calls.map(([url]) => url);
const drawnBackground = () => vi.mocked(renderQRBlob).mock.calls.at(-1)?.[0].bgColor;

/** The share sheet, which the test answers. */
function openSheet() {
  let answer = { share: () => {}, close: () => {}, refuse: () => {} };
  const share = vi.fn(
    () =>
      new Promise<void>((resolve, reject) => {
        const fail = (name: string) => () => reject(new DOMException(name, name));
        answer = { share: resolve, close: fail("AbortError"), refuse: fail("NotAllowedError") };
      }),
  );
  vi.stubGlobal("navigator", { share });
  return { share, answer: () => answer };
}

describe("CodeFiles", () => {
  const onError = vi.fn();
  let files: CodeFiles;
  let leave: () => void;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", fetchMock);
    files = new CodeFiles(onError);
    leave = files.enter();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });
  const settle = () => vi.advanceTimersByTimeAsync(0);

  it("shares a transparent code on white, and saves its file without a background", async () => {
    const { share } = openSheet();
    const design = { ...DEFAULT_DESIGN, background: "#ffee00", isTransparent: true };
    void files.share(() => ({ ...SOURCE, design }));
    await settle();
    expect(share).toHaveBeenCalledOnce();
    expect(drawnBackground()).toBe("#ffffff");

    const other = new CodeFiles(onError);
    await other.download("png", () => ({ ...SOURCE, design }));
    expect(drawnBackground()).toBe("transparent");
    const colored = { ...design, isTransparent: false };
    void new CodeFiles(onError).share(() => ({ ...SOURCE, design: colored }));
    expect(drawnBackground()).toBe("#ffee00");
  });

  it.each([
    [true, ["/api/qr/track", "/api/qr/generate"], "saved"],
    [false, ["/api/qr/track"], "none"],
  ])("saves a copy of a download only in an account: %s", async (isSignedIn, expected, copy) => {
    await files.download("png", () => ({ ...SOURCE, isSignedIn }));
    await settle();
    expect(downloadBlob).toHaveBeenCalledOnce();
    expect(urls()).toEqual(expected);
    expect(files.state.last).toEqual({ target: "png", copy });
  });

  it("counts and saves a shared code one time, also with a download", async () => {
    const sheet = openSheet();
    void files.share(() => SOURCE);
    await settle();
    expect(urls()).toEqual([]);
    sheet.answer().share();
    await settle();
    expect(urls()).toEqual(["/api/qr/track", "/api/qr/generate"]);
    expect(files.state).toEqual({ current: null, last: { target: "share", copy: "saved" } });

    await files.download("pdf", () => SOURCE);
    expect(downloadBlob).toHaveBeenCalledOnce();
    expect(urls()).toHaveLength(2);
  });

  it("does not count a code when the user closes the sheet", async () => {
    const sheet = openSheet();
    void files.share(() => SOURCE);
    await settle();
    sheet.answer().close();
    await settle();
    expect(urls()).toEqual([]);
    expect(downloadBlob).not.toHaveBeenCalled();
    expect(files.state).toEqual({ current: null, last: null });
  });

  it("saves no copy for a user who is gone when the sheet answers", async () => {
    const sheet = openSheet();
    void files.share(() => SOURCE);
    await settle();
    leave();
    sheet.answer().share();
    await settle();
    expect(urls()).toEqual(["/api/qr/track"]);
    expect(files.state.last).toBeNull();
  });

  it("gives the file when the browser refuses the sheet", async () => {
    const sheet = openSheet();
    void files.share(() => SOURCE);
    await settle();
    sheet.answer().refuse();
    await settle();
    expect(downloadBlob).toHaveBeenCalledWith(expect.any(Blob), "qr-anvil-url.png");
    expect(files.state.last?.target).toBe("png");
  });

  it("does not give the file of an earlier code", async () => {
    const sheet = openSheet();
    void files.share(() => SOURCE);
    await settle();
    files.clear();
    sheet.answer().refuse();
    await settle();
    expect(downloadBlob).not.toHaveBeenCalled();
  });

  it("does nothing at a second tap, but does not wait for a sheet that never answers", async () => {
    const { share } = openSheet();
    void files.share(() => SOURCE);
    const getSource = vi.fn(() => SOURCE);
    void files.share(getSource);
    void files.download("png", getSource);
    await vi.advanceTimersByTimeAsync(999);
    expect(files.state.current).toBe("share");
    expect(getSource).not.toHaveBeenCalled();
    expect(share).toHaveBeenCalledOnce();

    await vi.advanceTimersByTimeAsync(1);
    expect(files.state.current).toBeNull();
    await files.download("png", getSource);
    expect(downloadBlob).toHaveBeenCalledOnce();
  });

  it("tells an error of the picture, and works again after it", async () => {
    openSheet();
    vi.mocked(renderQRBlob).mockRejectedValueOnce(new Error("no canvas"));
    await files.share(() => SOURCE);
    expect(onError.mock.calls).toEqual([[null], ["تعذّر إنشاء الباركود. حاول مرة أخرى."]]);
    expect(files.state.current).toBeNull();
  });

  it("does nothing while the code is not ready", async () => {
    await files.download("png", () => null);
    expect(renderQRBlob).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });

  it("tells its listeners each change of the state", async () => {
    const listener = vi.fn();
    const stop = files.subscribe(listener);
    files.clear();
    expect(listener).not.toHaveBeenCalled();
    await files.download("svg", () => SOURCE);
    expect(listener).toHaveBeenCalled();
    stop();
    listener.mockClear();
    files.clear();
    expect(files.state.last).toBeNull();
    expect(listener).not.toHaveBeenCalled();
  });
});
