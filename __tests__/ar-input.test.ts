import { describe, expect, it } from "vitest";
import { getColorProblem, parseHexColor } from "@/lib/ar/colors";
import { AR_QR_TYPES, EMPTY_FORM, getFormContent } from "@/lib/ar/form";
import { parseLink, toReadableAddress } from "@/lib/ar/link";
import { COLOR_PROBLEM_TEXT, FORM_PROBLEM_TEXT } from "@/lib/ar/messages";
import { OTHER_COUNTRY, parsePhone, PHONE_COUNTRIES } from "@/lib/ar/phone";
import { buildQRData, isTrackableAddress, MAX_CONTENT_LENGTH } from "@/lib/qr";

const RLM = "\u200f";

describe("parseLink", () => {
  it.each([
    ["example.com", "https://example.com"],
    ["  example.com/menu ", "https://example.com/menu"],
    ["http://example.com", "http://example.com"],
    ["HTTPS://Example.com/Menu", "HTTPS://Example.com/Menu"],
    ["https:/example.com", "https://example.com"],
    ["https://https://example.com", "https://example.com"],
    [`${RLM}https://example.com/a${RLM}`, "https://example.com/a"],
    ["https://example.com/?q=1&b=2#top", "https://example.com/?q=1&b=2#top"],
    ["https://192.168.1.10/menu", "https://192.168.1.10/menu"],
  ])("reads %j as %s", (input, address) => {
    expect(parseLink(input)).toEqual({ status: "ok", address });
  });

  it("writes Arabic letters in the ASCII form", () => {
    expect(parseLink("https://example.com/قلم")).toEqual({
      status: "ok",
      address: "https://example.com/%D9%82%D9%84%D9%85",
    });
    expect(parseLink("موقع.com")).toEqual({
      status: "ok",
      address: "https://xn--4gbrim.com/",
    });
  });

  it.each(["", "   ", RLM])("reads %j as empty", (input) => {
    expect(parseLink(input)).toEqual({ status: "empty" });
  });

  it.each(["قائمة الطعام", "menu", "1.5", "name@example.com", "ftp://example.com", "https://"])(
    "does not accept %j",
    (input) => {
      expect(parseLink(input)).toMatchObject({ status: "invalid", problem: "not-a-link" });
    },
  );

  it("offers the address in a longer text", () => {
    expect(parseLink("شاهد القائمة: https://example.com/menu.")).toEqual({
      status: "invalid",
      problem: "text-with-link",
      found: "https://example.com/menu",
    });
  });

  it("counts the length of the encoded address", () => {
    const letters = Math.ceil(MAX_CONTENT_LENGTH / 6);
    expect(parseLink(`https://example.com/${"م".repeat(letters)}`)).toEqual({
      status: "invalid",
      problem: "too-long",
    });
  });

  it("gives only addresses that the API accepts for an editable code", () => {
    for (const input of ["example.com", "موقع.com/قلم", "http://example.com:8080/x"]) {
      const link = parseLink(input);
      expect(link.status === "ok" && isTrackableAddress(link.address)).toBe(true);
    }
  });
});

describe("toReadableAddress", () => {
  it.each([
    ["https://example.com/%D9%82%D9%84%D9%85?q=%D8%A3#%D8%A8", "https://example.com/قلم?q=أ#ب"],
    ["https://example.com/caf%C3%A9", "https://example.com/café"],
    // An encoded reserved character has another meaning than the character.
    ["https://example.com/a%2Fb%3Fc%25", "https://example.com/a%2Fb%3Fc%25"],
    // Not UTF-8, and a direction mark that nobody can see.
    ["https://example.com/%C7%E1", "https://example.com/%C7%E1"],
    ["https://example.com/%E2%80%AE", "https://example.com/%E2%80%AE"],
    ["https://example.com/%C2%A0", "https://example.com/%C2%A0"],
  ])("shows %s as %s", (address, readable) => {
    expect(toReadableAddress(address)).toBe(readable);
    expect(parseLink(readable)).toEqual({ status: "ok", address });
  });
});

describe("parsePhone", () => {
  it.each([
    "0501234567",
    "501234567",
    "050 123 4567",
    "050-123-4567",
    "+966501234567",
    "966501234567+",
    "+966 (0) 50 123 4567",
    "00966501234567",
    "966501234567",
    "٠٥٠١٢٣٤٥٦٧",
    "۰۵۰۱۲۳۴۵۶۷",
    `${RLM}0501234567`,
  ])("reads the Saudi number %j", (input) => {
    expect(parsePhone("966", input)).toEqual({
      status: "ok",
      number: "966501234567",
      isUnusualLength: false,
    });
  });

  it("keeps the country of a full number", () => {
    expect(parsePhone("966", "+201001234567")).toMatchObject({ number: "201001234567" });
    expect(parsePhone(OTHER_COUNTRY, "447700900123")).toMatchObject({ number: "447700900123" });
  });

  it("does not read the start of a local number as the country code", () => {
    // An Egyptian number can start with 20 after the zero.
    expect(parsePhone("20", "0201234567")).toMatchObject({ number: "20201234567" });
  });

  it("tells when the length is not usual", () => {
    expect(parsePhone("966", "05012345")).toMatchObject({ status: "ok", isUnusualLength: true });
  });

  it.each(["abc", "123", "+", "0000", "1234567890123456"])("does not accept %j", (input) => {
    expect(parsePhone("966", input)).toEqual({ status: "invalid" });
  });

  it("has each calling code one time", () => {
    const codes = PHONE_COUNTRIES.map(({ code }) => code);
    expect(new Set(codes).size).toBe(codes.length);
  });
});

describe("getFormContent", () => {
  it.each(AR_QR_TYPES)("is empty for an empty %s form", (type) => {
    expect(getFormContent(type, EMPTY_FORM)).toEqual({ status: "empty" });
  });

  const read = (...args: Parameters<typeof getFormContent>) => {
    const result = getFormContent(...args);
    return result.status === "ok" ? buildQRData(args[0], result.content) : result;
  };

  it("makes the content of each type", () => {
    expect(read("URL", { ...EMPTY_FORM, link: "example.com" })).toBe("https://example.com");
    expect(read("PLAIN_TEXT", { ...EMPTY_FORM, text: " أهلًا بكم\nالطابق 2 " })).toBe(
      "أهلًا بكم\nالطابق 2",
    );
    expect(
      read("WHATSAPP", { ...EMPTY_FORM, phone: "0501234567", message: "أريد حجز طاولة" }),
    ).toBe(`https://wa.me/966501234567?text=${encodeURIComponent("أريد حجز طاولة")}`);
    expect(
      read("WIFI", { ...EMPTY_FORM, wifiName: "مقهى الورد", wifiPassword: "coffee;123" }),
    ).toBe("WIFI:T:WPA;S:مقهى الورد;P:coffee\\;123;;");
    expect(
      read("WIFI", {
        ...EMPTY_FORM,
        wifiName: "Guest",
        wifiPassword: "typed before",
        wifiSecurity: "nopass",
        wifiHidden: true,
      }),
    ).toBe("WIFI:T:nopass;S:Guest;H:true;;");
  });

  it("finds a Wi-Fi password that cannot work", () => {
    const form = { ...EMPTY_FORM, wifiName: "Cafe" };
    expect(read("WIFI", form)).toEqual({ status: "invalid", problem: "wifi-password-missing" });
    expect(read("WIFI", { ...form, wifiPassword: "1234567" })).toEqual({
      status: "invalid",
      problem: "wifi-password-short",
    });
    expect(read("WIFI", { ...form, wifiPassword: "12345", wifiSecurity: "WEP" })).toBe(
      "WIFI:T:WEP;S:Cafe;P:12345;;",
    );
  });

  it("does not accept content that the API refuses", () => {
    const text = "م".repeat(MAX_CONTENT_LENGTH + 1);
    expect(read("PLAIN_TEXT", { ...EMPTY_FORM, text })).toEqual({
      status: "invalid",
      problem: "too-long",
    });
  });
});

describe("colors", () => {
  it.each([
    ["#1A2B3C", "#1a2b3c"],
    ["1a2b3c", "#1a2b3c"],
    [" #abc ", "#aabbcc"],
    ["#١٢٣", "#112233"],
  ])("reads %j as %s", (input, color) => {
    expect(parseHexColor(input)).toBe(color);
  });

  it.each(["", "#12", "red", "#12345g", "#1234567"])("does not accept %j", (input) => {
    expect(parseHexColor(input)).toBeNull();
  });

  it("finds colors that a camera cannot read", () => {
    expect(getColorProblem("#000000", "#ffffff")).toBeNull();
    expect(getColorProblem("#000000", "transparent")).toBeNull();
    expect(getColorProblem("#ffff00", "#ffffff")).toBe("low-contrast");
    expect(getColorProblem("#ffffff", "transparent")).toBe("low-contrast");
    expect(getColorProblem("#ffffff", "#000000")).toBe("inverted");
  });
});

describe("problem texts", () => {
  it.each([...Object.values(FORM_PROBLEM_TEXT), ...Object.values(COLOR_PROBLEM_TEXT)])(
    "is Arabic: %s",
    (text) => {
      expect(text).toMatch(/^[\u0600-\u06ff]/);
    },
  );
});
