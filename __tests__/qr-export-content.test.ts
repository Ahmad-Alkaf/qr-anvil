import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildQRData,
  DEFAULT_LOGO_MARGIN,
  DEFAULT_LOGO_OVERSCAN,
  DEFAULT_LOGO_SIZE,
  type QRTypeValue,
} from "@/lib/qr";
import { renderQRBlob } from "@/lib/qr-export";
import { drawPreview } from "@/lib/qr-preview-render";
import { getRenderErrorMessage, toQRByteString } from "@/lib/qr-styling-options";
import { decodeQRImage } from "./helpers/decode-qr";
import { svgDomGlobals } from "./helpers/svg-dom";

const LEVELS = ["L", "M", "Q", "H"] as const;

const TEXTS: [string, string][] = [
  ["French", "Café Forêt, ça va"],
  ["German", "Müller Straße 5"],
  ["Spanish", "Señal del Niño"],
  ["Arabic", "مقهى القهوة"],
  ["Urdu", "میرا گھر ٹیلی فون"],
  ["Hindi", "मेरा वाईफ़ाई"],
  ["Chinese", "咖啡店 免费无线网络"],
  ["Russian", "Кофейня"],
  ["the euro sign", "Menu: 5 €"],
  ["a long dash", "Menu – lunch — dinner"],
  ["emoji", "Party 🎉😀👨‍👩‍👧"],
  ["mixed directions", "فاتورة رقم 12 - ABC (50%)"],
];

function renderSvg(data: string, errorCorrection: (typeof LEVELS)[number] = "M") {
  return renderQRBlob({
    data,
    format: "svg",
    fgColor: "#000000",
    bgColor: "#FFFFFF",
    errorCorrection,
    dotType: "square",
    cornerSquareType: "square",
    cornerDotType: "square",
  });
}

async function scan(data: string, errorCorrection?: (typeof LEVELS)[number]) {
  const file = await renderSvg(data, errorCorrection);
  return decodeQRImage(Buffer.from(await file.arrayBuffer()));
}

async function drawAndScanPreview(value: string) {
  const { default: QRCodeStyling } = await import("qr-code-styling");
  const frame = document.createElement("div");
  await drawPreview(QRCodeStyling, frame, {
    value,
    size: 256,
    fgColor: "#000000",
    bgColor: "#FFFFFF",
    level: "M",
    dotType: "square",
    cornerSquareType: "square",
    cornerDotType: "square",
    logoImage: null,
    logoSize: DEFAULT_LOGO_SIZE,
    logoMargin: DEFAULT_LOGO_MARGIN,
    logoOverscan: DEFAULT_LOGO_OVERSCAN,
  });
  const svg = frame.querySelector("svg");
  if (!svg) throw new Error("The preview has no SVG");
  return decodeQRImage(Buffer.from(new XMLSerializer().serializeToString(svg)));
}

beforeEach(() => {
  for (const [name, value] of Object.entries(svgDomGlobals)) {
    vi.stubGlobal(name, value);
  }
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the content of the live preview", () => {
  it.each([["ASCII", "https://example.com/menu?a=1"], ...TEXTS])(
    "keeps %s",
    async (_name, text) => {
      expect(await drawAndScanPreview(text)).toBe(text);
    },
  );

  it("refuses a text that does not fit", async () => {
    const error = await drawAndScanPreview("م".repeat(1477)).catch((reason) => reason);
    expect(getRenderErrorMessage(error, { hasLogo: false, level: "M", editable: true })).toBe(
      "This content is too long for one QR code. Shorten it.",
    );
  });
});

describe("the content of a downloaded code", () => {
  it.each(TEXTS)("keeps %s", async (_name, text) => {
    expect(await scan(text)).toBe(text);
  });

  it.each(LEVELS)("keeps Arabic text at error correction level %s", async (level) => {
    expect(await scan("أهلاً بكم في المطعم", level)).toBe("أهلاً بكم في المطعم");
  });

  const inputs: [QRTypeValue, string][] = [
    ["URL", "https://ar.wikipedia.org/wiki/رمز_الاستجابة_السريعة"],
    ["PDF", "https://example.com/قائمة.pdf"],
    ["PLAIN_TEXT", "السطر الأول\nالسطر الثاني"],
    [
      "WIFI",
      JSON.stringify({ ssid: "مقهى القهوة", password: "قهوة;123", encryption: "WPA" }),
    ],
    [
      "VCARD",
      JSON.stringify({ firstName: "أحمد", lastName: "سالم", org: "مقهى", phone: "+966500000000" }),
    ],
    ["EMAIL", JSON.stringify({ email: "a@example.com", subject: "سؤال", body: "مرحباً" })],
    ["SMS", JSON.stringify({ phone: "+966500000000", message: "مرحباً" })],
    ["WHATSAPP", JSON.stringify({ phone: "+966500000000", message: "مرحباً" })],
  ];

  it.each(inputs)("keeps Arabic input of the type %s", async (type, content) => {
    const data = buildQRData(type, content);
    expect(await scan(data)).toBe(data);
  });

  it("keeps a long Arabic text, and refuses one that does not fit", async () => {
    // One QR code holds 2,953 bytes at level L, and each Arabic letter has 2.
    const longest = "م".repeat(1476);
    expect(await scan(longest, "L")).toBe(longest);

    const error = await renderSvg("م".repeat(1477), "L").catch((reason) => reason);
    expect(getRenderErrorMessage(error, { hasLogo: false, level: "L", editable: true })).toBe(
      "This content is too long for one QR code. Shorten it.",
    );
  });
});

describe("toQRByteString", () => {
  it("does not change ASCII content, so existing codes stay the same", () => {
    const ascii = Array.from({ length: 128 }, (_, code) =>
      String.fromCharCode(code),
    ).join("");
    expect(toQRByteString(ascii)).toBe(ascii);
    expect(toQRByteString("")).toBe("");
  });

  it.each(TEXTS)("gives the UTF-8 bytes of %s", (_name, text) => {
    expect(Buffer.from(toQRByteString(text), "latin1").toString("utf8")).toBe(text);
  });
});
