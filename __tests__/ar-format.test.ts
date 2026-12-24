import { describe, expect, it } from "vitest";
import {
  formatDate,
  formatScanCount,
  getCountryName,
  getDefaultCodeName,
  getDeviceName,
  shortenAddress,
  summarizeCode,
} from "@/lib/ar/format";
import { describeApiError, describeRenderError } from "@/lib/ar/messages";
import { getEnglishPath } from "@/lib/ar/paths";

describe("Arabic formats", () => {
  it.each([
    [0, "لا توجد مسحات"],
    [1, "مسحة واحدة"],
    [2, "مسحتان"],
    [3, "3 مسحات"],
    [10, "10 مسحات"],
    [11, "11 مسحة"],
    [100, "100 مسحة"],
    [103, "103 مسحات"],
    [1250, "1,250 مسحة"],
  ])("counts %i scans", (count, text) => {
    expect(formatScanCount(count)).toBe(text);
  });

  it("writes a date with the Gregorian calendar and Latin digits", () => {
    const date = new Date("2026-12-23T22:00:00Z");
    expect(formatDate(date, "UTC")).toBe("23 ديسمبر 2026");
    // The code was made at 01:00 of the next day.
    expect(formatDate(date, "Asia/Riyadh")).toBe("24 ديسمبر 2026");
  });

  it("names countries and devices", () => {
    expect(getCountryName("SA")).toBe("المملكة العربية السعودية");
    expect(getCountryName("PS")).toBe("فلسطين");
    expect(getCountryName("IL")).toBe("فلسطين المحتلة");
    expect(getCountryName("T1")).toBe("T1");
    expect(getCountryName(null)).toBeNull();
    expect(getDeviceName("Mobile")).toBe("جوال");
    expect(getDeviceName(null)).toBeNull();
  });

  it("shortens an address to its readable part", () => {
    expect(shortenAddress("https://www.example.com/")).toBe("example.com");
    expect(shortenAddress("http://example.com/%D9%82%D9%84%D9%85")).toBe("example.com/قلم");
  });
});

describe("summarizeCode", () => {
  const code = { isDirect: true, destinationUrl: null };

  it("shows where an editable code goes", () => {
    expect(
      summarizeCode({
        type: "URL",
        content: "https://example.com/old",
        isDirect: false,
        destinationUrl: "https://example.com/new",
      }),
    ).toEqual({ text: "https://example.com/new", isAddress: true });
  });

  it("does not show a Wi-Fi password", () => {
    const content = JSON.stringify({ ssid: "Cafe", password: "secret-123" });
    expect(summarizeCode({ ...code, type: "WIFI", content }).text).toBe("شبكة: Cafe");
  });

  it("shows the main part of the types that the English page makes", () => {
    const summarize = (type: "VCARD" | "EMAIL" | "SMS", fields: object) =>
      summarizeCode({ ...code, type, content: JSON.stringify(fields) }).text;
    expect(summarize("VCARD", { firstName: "Sara", lastName: "Ali" })).toBe("Sara Ali");
    expect(summarize("EMAIL", { email: "a@example.com" })).toBe("a@example.com");
    expect(summarize("SMS", { phone: "+966501234567" })).toBe("+966501234567");
  });

  it("does not fail on content that is not JSON", () => {
    expect(summarizeCode({ ...code, type: "WIFI", content: "text" }).text).toBe("شبكة: ");
    expect(getDefaultCodeName("WIFI")).toBe("باركود واي فاي");
  });
});

describe("Arabic messages", () => {
  it.each([null, 400, 401, 404, 429, 500])("has a text for the status %s", (status) => {
    expect(describeApiError(status)).toMatch(/^[\u0600-\u06ff][^a-z]+$/i);
  });

  it("has a text for each render error", () => {
    const context = { hasLogo: false, level: "M", editable: true } as const;
    const tooLong = "code length overflow. (18684>18672)";
    expect(describeRenderError(tooLong, context)).toContain("مقاومة التلف");
    expect(describeRenderError(tooLong, { ...context, level: "L" })).toContain("أطول");
    expect(describeRenderError(tooLong, { ...context, hasLogo: true })).toContain("شعار");
    expect(describeRenderError(new Error("other"), context)).toBe(
      "تعذّر إنشاء الباركود. حاول مرة أخرى.",
    );
  });

  it("names the connection when the PDF part does not load", () => {
    const context = { hasLogo: false, level: "M", editable: true } as const;
    const turbopack = Object.assign(new Error("Failed to load chunk /_next/a.js"), {
      name: "ChunkLoadError",
    });
    const safari = new TypeError("Importing a module script failed.");
    for (const error of [turbopack, safari]) {
      expect(describeRenderError(error, context)).toContain("تأكد من الإنترنت");
    }
  });
});

describe("getEnglishPath", () => {
  it.each([
    ["/ar", "/"],
    ["/ar/", "/"],
    ["/ar/sign-in", "/sign-in"],
    ["/ar/dashboard/qr-codes/c1", "/dashboard/qr-codes/c1"],
    ["/article", "/article"],
  ])("%s has the English page %s", (path, english) => {
    expect(getEnglishPath(path)).toBe(english);
  });
});
