import { describe, expect, it } from "vitest";
import { SITE_URL } from "@/lib/constants";
import {
  getTrackableDestination,
  MAX_CONTENT_LENGTH,
  MAX_DESTINATION_LENGTH,
  qrPatchSchema,
} from "@/lib/qr";

const DESIGN_KEYS = [
  "foregroundColor",
  "backgroundColor",
  "size",
  "errorCorrection",
  "dotType",
  "cornerSquareType",
  "cornerDotType",
  "logoSize",
  "logoMargin",
  "logoOverscan",
  "logoUrl",
] as const;

describe("qrPatchSchema", () => {
  it("keeps absent design keys absent so a partial update does not reset the design", () => {
    const parsed = qrPatchSchema.parse({
      name: "asdf asdf",
      destinationUrl: "https://qr-anvil.com",
    });

    for (const key of DESIGN_KEYS) {
      expect(parsed, `${key} must stay absent`).not.toHaveProperty(key);
    }
    expect(Object.keys(parsed).sort()).toEqual(["destinationUrl", "name"]);
  });

  it("keeps the design untouched when only the destination changes", () => {
    const parsed = qrPatchSchema.parse({
      destinationUrl: "https://qr-anvil.com/new",
    });

    expect(Object.keys(parsed)).toEqual(["destinationUrl"]);
  });

  it("keeps design values that the body supplies", () => {
    const parsed = qrPatchSchema.parse({
      foregroundColor: "#112233",
      backgroundColor: "transparent",
      size: 512,
      errorCorrection: "H",
      dotType: "dots",
      cornerSquareType: "dot",
      cornerDotType: "dot",
      logoSize: 0.3,
      logoMargin: 0.02,
      logoOverscan: 0.2,
    });

    expect(parsed).toMatchObject({
      foregroundColor: "#112233",
      backgroundColor: "transparent",
      size: 512,
      errorCorrection: "H",
      dotType: "dots",
      cornerSquareType: "dot",
      cornerDotType: "dot",
    });
  });

  it("allows an explicit null logo so the owner can remove the logo", () => {
    const parsed = qrPatchSchema.parse({ logoUrl: null });
    expect(parsed).toHaveProperty("logoUrl", null);
  });

  it("rejects an invalid design value", () => {
    expect(qrPatchSchema.safeParse({ foregroundColor: "red" }).success).toBe(false);
    expect(qrPatchSchema.safeParse({ size: 10 }).success).toBe(false);
  });
});

describe("the destination edit and the reservation use the same address check", () => {
  const longAddress = `https://example.com/?q=${"a".repeat(2100)}`;

  it.each([
    "https://example.com/page?a=1",
    "http://example.com",
    "https://bücher.de/",
    "https://пример.рф/",
    "https://192.168.0.1/menu",
    "https://[::1]/menu",
    "http://intranet/menu",
    "http://localhost:3000",
    "https://my_shop.example.com",
    "https://example.com/a path",
    longAddress,
  ])("accepts %s", (address) => {
    expect(getTrackableDestination("URL", address)).toBe(address);
    expect(qrPatchSchema.parse({ destinationUrl: address })).toEqual({
      destinationUrl: address,
    });
  });

  it.each([
    "",
    "example.com",
    "https://",
    "https://my shop",
    "https://my%20shop",
    "https:/example.com",
    "ftp://example.com",
    "javascript:alert(1)",
  ])("refuses %j with a message that says what to enter", (address) => {
    expect(getTrackableDestination("URL", address)).toBeNull();
    const parsed = qrPatchSchema.safeParse({ destinationUrl: address });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues.map((issue) => issue.message)).toEqual([
      "Enter a full web address, such as https://example.com.",
    ]);
  });

  // Such a code can open itself, and then a scan never ends.
  it.each([
    `${SITE_URL}/r/abc12345`,
    `${SITE_URL.toUpperCase()}/r/abc12345?x=1`,
    SITE_URL.replace("://", "://www.") + "/r/abc12345",
  ])("refuses %s, the short link of a Tracked code", (address) => {
    expect(getTrackableDestination("URL", address)).toBeNull();
    const parsed = qrPatchSchema.safeParse({ destinationUrl: address });
    expect(parsed.error?.issues.map((issue) => issue.message)).toEqual([
      "This is the short link of a Tracked code. Enter the address that it must open.",
    ]);
  });

  it.each([`${SITE_URL}/ar`, "https://example.com/r/abc12345", `${SITE_URL}/register`])(
    "accepts %s, which is no short link",
    (address) => {
      expect(getTrackableDestination("URL", address)).toBe(address);
    },
  );

  it("removes the spaces around an address", () => {
    expect(qrPatchSchema.parse({ destinationUrl: " https://example.com " })).toEqual({
      destinationUrl: "https://example.com",
    });
  });

  it.each(["€", "م", "\"", "a"])(
    "accepts the wa.me address of the longest message made of %s",
    (character) => {
      const contentOf = (length: number) =>
        JSON.stringify({ phone: "15550100", message: character.repeat(length) });
      const perCharacter = contentOf(1).length - contentOf(0).length;
      const content = contentOf(
        Math.floor((MAX_CONTENT_LENGTH - contentOf(0).length) / perCharacter)
      );
      expect(content.length).toBeGreaterThan(MAX_CONTENT_LENGTH - 2);

      const destinationUrl = getTrackableDestination("WHATSAPP", content);
      expect(qrPatchSchema.parse({ destinationUrl })).toEqual({ destinationUrl });
    }
  );

  it("counts the encoded address, because the redirect sends that form", () => {
    const base = "https://example.com/?q=";
    // "م" is "%D9%85" in the encoded address: 6 characters.
    const letters = Math.floor((MAX_DESTINATION_LENGTH - base.length) / 6);
    const parse = (count: number) =>
      qrPatchSchema.safeParse({ destinationUrl: base + "م".repeat(count) });

    expect(parse(letters).success).toBe(true);
    for (const count of [letters + 1, MAX_DESTINATION_LENGTH]) {
      expect(parse(count).error?.issues.map((issue) => issue.message)).toEqual([
        "This web address is too long.",
      ]);
    }
  });

  it("refuses an address above the length limit", () => {
    const base = "https://example.com/";
    const atLimit = base + "a".repeat(MAX_DESTINATION_LENGTH - base.length);
    expect(qrPatchSchema.safeParse({ destinationUrl: atLimit }).success).toBe(true);
    expect(qrPatchSchema.safeParse({ destinationUrl: `${atLimit}a` }).success).toBe(false);
  });
});
