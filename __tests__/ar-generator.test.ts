import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ArabicCodeEditor } from "@/components/ar/dashboard/code-editor";
import type { Downloads } from "@/components/ar/generator/downloads";
import { ArabicGenerator } from "@/components/ar/generator/generator";
import type { CodeForm } from "@/components/dashboard/code-form";
import { EMPTY_WORK, type GeneratorWork } from "@/lib/ar/draft";
import { DEFAULT_LOGO_MARGIN, DEFAULT_LOGO_OVERSCAN, DEFAULT_LOGO_SIZE } from "@/lib/qr";
import { renderQRBlob } from "@/lib/qr-export";

/** What the mocked parts of the pages use and get. */
const page = vi.hoisted(() => ({
  work: null as unknown,
  isLogoPreparing: false,
  downloads: null as unknown,
  codeForm: null as unknown,
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/components/ar/use-account", () => ({
  useAccount: () => ({ state: "signed-out", userId: null, isSigningOut: false }),
}));
vi.mock("@/components/ar/generator/use-work", () => ({
  useWork: () => ({ work: page.work, changeWork: () => {}, hasHiddenWork: false }),
}));
vi.mock("@/components/ar/generator/use-logo", () => ({
  useLogo: () => ({ preview: null, isPreparing: page.isLogoPreparing, problem: null }),
}));
vi.mock("@/components/ar/generator/downloads", () => ({
  Downloads: (props: unknown) => {
    page.downloads = props;
    return null;
  },
  FileNote: () => null,
}));
vi.mock("@/components/dashboard/code-form", () => ({
  CodeForm: (props: unknown) => {
    page.codeForm = props;
    return null;
  },
}));
vi.mock("@/lib/qr-export", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/qr-export")>()),
  renderQRBlob: vi.fn(async () => new Blob()),
  downloadBlob: vi.fn(),
}));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("ArabicGenerator", () => {
  const render = (changes: Partial<GeneratorWork>) => {
    page.work = { ...EMPTY_WORK, ...changes };
    return renderToStaticMarkup(createElement(ArabicGenerator));
  };
  beforeEach(() => {
    vi.mocked(renderQRBlob).mockClear();
    vi.stubGlobal("fetch", async () => Response.json({}));
  });

  it.each([
    ["Asia/Dubai", "971"],
    ["Asia/Riyadh", "966"],
  ])("starts a WhatsApp code in %s with the country %s", (timeZone, country) => {
    const { resolvedOptions } = Intl.DateTimeFormat.prototype;
    vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockImplementation(function (
      this: Intl.DateTimeFormat,
    ) {
      return { ...resolvedOptions.call(this), timeZone };
    });
    expect(render({ type: "WHATSAPP" })).toContain(`<option value="${country}" selected="">`);
  });

  it("offers an editable code for a long message, but not for a long text", () => {
    const long = "نص طويل ".repeat(60);
    const offer = "حوّله إلى باركود قابل للتعديل";
    const message = { ...EMPTY_WORK.form, phone: "501234567", message: long };
    expect(render({ type: "WHATSAPP", form: message })).toContain(offer);
    expect(render({ type: "PLAIN_TEXT", form: { ...EMPTY_WORK.form, text: long } })).not.toContain(
      offer,
    );
  });

  it.each([
    [true, 0],
    [false, 1],
  ])("makes a file only with the new logo (logo in preparation: %s)", (isPreparing, count) => {
    page.isLogoPreparing = isPreparing;
    const readButtons = () => {
      render({ form: { ...EMPTY_WORK.form, link: "example.com" } });
      return page.downloads as Parameters<typeof Downloads>[0];
    };
    // The buttons look disabled, but they still get the taps.
    readButtons().onDownload("png");
    expect(renderQRBlob).toHaveBeenCalledTimes(count);
    readButtons().onShare();
    expect(renderQRBlob).toHaveBeenCalledTimes(2 * count);
  });
});

describe("ArabicCodeEditor", () => {
  const getSentAddress = (isDirect: boolean) => {
    renderToStaticMarkup(
      createElement(ArabicCodeEditor, {
        id: "code-1",
        type: "URL",
        qrData: "https://example.com/menu",
        isDirect,
        name: null,
        destinationUrl: "https://example.com/menu",
        fgColor: "#000000",
        bgColor: "#ffffff",
        errorCorrection: "M",
        style: {
          dotType: "square",
          cornerSquareType: "square",
          cornerDotType: "square",
          logoSize: DEFAULT_LOGO_SIZE,
          logoMargin: DEFAULT_LOGO_MARGIN,
          logoOverscan: DEFAULT_LOGO_OVERSCAN,
        },
        logoImage: null,
      }),
    );
    return (page.codeForm as Parameters<typeof CodeForm>[0]).getAddress();
  };

  it("sends an address only for an editable code", () => {
    expect(getSentAddress(true)).toBeUndefined();
    expect(getSentAddress(false)).toBe("https://example.com/menu");
  });
});
