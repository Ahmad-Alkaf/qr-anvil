import { beforeEach, describe, expect, it, vi } from "vitest";
import { getPageLanguage } from "@/lib/accept-language";
import { SITE_URL } from "@/lib/constants";

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  getReservedRedirect: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ prisma: { qRCode: { findUnique: mocks.findUnique } } }));
vi.mock("@/lib/tracked-reservation", () => ({
  getReservedRedirect: mocks.getReservedRedirect,
}));

import { GET } from "@/app/r/[shortCode]/route";

describe("getPageLanguage", () => {
  it.each([
    ["ar-SA,ar;q=0.9,en;q=0.8", "ar"],
    ["en-US,en;q=0.9,ar;q=0.8", "en"],
    ["fr-FR,ar;q=0.5", "ar"],
    ["en;q=0.5,ar;q=0.9", "ar"],
    ["en-GB; q=0.5, AR-eg; q=0.9", "ar"],
    ["ar;q=0,en;q=0.1", "en"],
    ["ar;q=0", "en"],
    ["ar;q=x", "en"],
    ["*", "en"],
    ["ur-PK", "en"],
    ["arn", "en"],
    ["", "en"],
    [null, "en"],
  ])("%j gives %s", (header, language) => {
    expect(getPageLanguage(header)).toBe(language);
  });
});

describe("GET /r/[shortCode] for a deleted code", () => {
  const scan = (headers: HeadersInit = {}) =>
    GET(new Request("http://localhost/r/gone", { headers }), {
      params: Promise.resolve({ shortCode: "gone" }),
    });

  beforeEach(() => {
    mocks.findUnique.mockReset().mockResolvedValue(null);
    mocks.getReservedRedirect.mockReset().mockResolvedValue(null);
  });

  it("answers in Arabic, with the link to the Arabic page", async () => {
    const response = await scan({ "accept-language": "ar-SA,ar;q=0.9" });
    const html = await response.text();
    expect(html).toContain('<html lang="ar" dir="rtl">');
    expect(html).toContain("<h1>هذا الباركود لم يعد يعمل</h1>");
    expect(html).toContain(`href="${SITE_URL}/ar"`);
  });

  it("answers in English without the header", async () => {
    const html = await (await scan()).text();
    expect(html).toContain('<html lang="en" dir="ltr">');
    expect(html).toContain("<h1>This QR code is no longer active</h1>");
    expect(html).toContain(`href="${SITE_URL}"`);
  });

  it.each(["ar", "en"])("is not kept and not in search results: %s", async (language) => {
    const response = await scan({ "accept-language": language });
    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-robots-tag")).toContain("noindex");
    expect(await response.text()).toContain('<meta name="robots" content="noindex">');
  });
});
