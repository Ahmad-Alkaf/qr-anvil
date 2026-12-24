import { describe, expect, it, vi } from "vitest";
import { getColorProblem, parseHexColor } from "@/lib/ar/colors";
import { getDestinationAddress, getPresentType, readDestination } from "@/lib/ar/destination";
import {
  AR_QR_TYPES,
  EMPTY_FORM,
  getFormContent,
  readWifiPassword,
  withPhoneCountry,
  type ContentForm,
} from "@/lib/ar/form";
import { trimDirectionMarks } from "@/lib/ar/input";
import {
  getAddressParts,
  isSharedFile,
  parseLink,
  toReadableAddress,
} from "@/lib/ar/link";
import { COLOR_PROBLEM_TEXT, FORM_PROBLEM_TEXT } from "@/lib/ar/messages";
import {
  getLocalPhoneCountry,
  OTHER_COUNTRY,
  parsePhone,
  PHONE_COUNTRIES,
} from "@/lib/ar/phone";
import {
  buildQRData,
  isTrackableAddress,
  MAX_CONTENT_LENGTH,
  MAX_DESTINATION_LENGTH,
} from "@/lib/qr";
import { addHttpsPrefix, getUrlWarning } from "@/lib/url-input";

// SITE_URL in the tests is "http://localhost:3000", which is not a public link.
vi.mock("@/lib/constants", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/constants")>()),
  SITE_URL: "https://qr-anvil.com",
}));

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
    ["https://example.com،", "https://example.com"],
    ["example.com.", "https://example.com"],
    ["https://example.com/a.", "https://example.com/a."],
    ["example.com/menu؛ ", "https://example.com/menu"],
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
    expect(parseLink("موقع.السعودية")).toEqual({
      status: "ok",
      address: "https://xn--4gbrim.xn--mgberp4a5d4ar/",
    });
  });

  it.each(["", "   ", RLM])("reads %j as empty", (input) => {
    expect(parseLink(input)).toEqual({ status: "empty" });
  });

  it.each([
    "قائمة الطعام",
    "menu",
    "1.5",
    "name@example.com",
    "ftp://example.com",
    "https://",
  ])("does not accept %j", (input) => {
    expect(parseLink(input)).toMatchObject({ status: "invalid", problem: "not-a-link" });
  });

  it.each([
    ["شاهد القائمة: https://example.com/menu.", "https://example.com/menu"],
    ["الموقع: example.com/menu شكرًا", "https://example.com/menu"],
    ["الموقع:example.com", "https://example.com"],
    ["example.com أو https://example.org", "https://example.org"],
    ["@coffee_house https://instagram.com/coffee_house", "https://instagram.com/coffee_house"],
    ["@coffee_house example.com/menu", "https://example.com/menu"],
  ])("offers the address in a longer text: %s", (input, found) => {
    expect(parseLink(input)).toEqual({ status: "invalid", problem: "text-with-link", found });
    expect(parseLink(found)).toEqual({ status: "ok", address: found });
  });

  it.each(["راسلنا على info.shop@example.com", "انستا: @salon.jeddah", "مغلق.افتح الباب"])(
    "offers no address that is not in the text: %s",
    (input) => {
      expect(parseLink(input)).toEqual({ status: "invalid", problem: "not-a-link" });
    },
  );

  it.each([
    "@salon.jeddah",
    " @salon.jeddah. ",
    `${RLM}@salon.jeddah`,
    "https://@salon.jeddah",
  ])("offers the pages of the account name %j", (input) => {
    expect(parseLink(input)).toEqual({
      status: "invalid",
      problem: "account-name",
      accounts: [
        { service: "انستقرام", address: "https://www.instagram.com/salon.jeddah" },
        { service: "تيك توك", address: "https://www.tiktok.com/@salon.jeddah" },
        { service: "سناب شات", address: "https://www.snapchat.com/@salon.jeddah" },
      ],
    });
  });

  it.each([
    ["@salon_jeddah", ["انستقرام", "تيك توك", "سناب شات", "X"]],
    // Too long for X and for Snapchat, and then also for TikTok.
    [`@${"a".repeat(16)}`, ["انستقرام", "تيك توك"]],
    [`@${"a".repeat(25)}`, ["انستقرام"]],
    ["@salon-jeddah", ["سناب شات"]],
    ["@7salon", ["انستقرام", "تيك توك", "X"]],
    ["@a", ["انستقرام", "X"]],
    ["@صالون", []],
    ["@.salon", []],
    ["@salon..jeddah", []],
    ["@salon/jeddah", []],
    [`@${"a".repeat(31)}`, []],
    // The first word can be the account of another person.
    ["@coffee house", []],
    ["@salon.jeddah شكرًا", []],
    ["@", []],
  ])("offers only the services that permit %s", (input, services) => {
    const link = parseLink(input);
    const accounts = link.status === "invalid" ? (link.accounts ?? []) : [];
    expect(link).toMatchObject({ problem: "account-name" });
    expect(accounts.map(({ service }) => service)).toEqual(services);
    for (const { address } of accounts) {
      expect(parseLink(address)).toEqual({ status: "ok", address });
    }
  });

  it.each([
    "menu.pdf",
    "MENU.PDF",
    "logo.png",
    "قائمة.pdf",
    "قائمة الطعام 2026.pdf",
    "menu (1).jpeg",
    "https://menu.pdf",
    `${RLM}menu.docx`,
    "C:\\Users\\menu.pdf",
    ..."gif heif heic svg txt csv vcf webp xls pptx mp3 mp4".split(" ").map((end) => `a.${end}`),
  ])("knows the name of a file: %j", (input) => {
    expect(parseLink(input)).toEqual({ status: "invalid", problem: "file-name" });
  });

  it.each(["example.com/menu.pdf", "example.com/?f=menu.pdf", "pdf.com", "menu.zip", "a.mp"])(
    "permits an address like a file: %s",
    (input) => {
      expect(parseLink(input)).toEqual({ status: "ok", address: `https://${input}` });
    },
  );

  it("offers the address beside the name of a file, and never the name", () => {
    expect(parseLink("menu.pdf: example.com")).toMatchObject({ found: "https://example.com" });
    expect(parseLink("هذا الملف menu.pdf وشكرًا")).toEqual({
      status: "invalid",
      problem: "not-a-link",
    });
    expect(parseLink("menu.pdf/page")).toMatchObject({ problem: "not-a-link" });
  });

  // The warning of the English page.
  const isRefusedInEnglish = (input: string) =>
    getUrlWarning(addHttpsPrefix(input)) === "domain";

  it.each([
    "@salon.jeddah",
    "name@example.com",
    "https://name:word@example.com",
    "my_shop.com",
    "-shop.com",
    "shop-.com",
    "shop..com",
    "shop.c",
    "shop.123",
    "my shop.com",
    "https://[::1]/menu",
  ])("refuses %s as the English page does", (input) => {
    expect(isRefusedInEnglish(input)).toBe(true);
    expect(parseLink(input).status).toBe("invalid");
  });

  it.each(["my-shop.co.uk/menu", "http://example.com:8080/?a=b#c", "medium.com/@salon"])(
    "accepts %s as the English page does",
    (input) => {
      expect(isRefusedInEnglish(input)).toBe(false);
      expect(parseLink(input).status).toBe("ok");
    },
  );

  it.each(["https://example.com؟", "https://example.com،شكرا"])(
    "does not read an Arabic mark as a part of the domain: %s",
    (input) => {
      expect(parseLink(input)).toMatchObject({
        status: "invalid",
        found: "https://example.com",
      });
    },
  );

  it("accepts a longer address for an edited code", () => {
    const input = `https://wa.me/966501234567?text=${"م".repeat(1000)}`;
    expect(parseLink(input)).toMatchObject({ problem: "too-long" });
    expect(parseLink(input, MAX_DESTINATION_LENGTH)).toMatchObject({ status: "ok" });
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

describe("isSharedFile", () => {
  it.each([
    ["https://drive.google.com/file/d/1a2b3c/view?usp=sharing", true],
    ["https://docs.google.com/document/d/1a2b3c/edit", true],
    ["https://onedrive.live.com/?id=1", true],
    ["https://1drv.ms/b/s!abc", true],
    ["https://www.dropbox.com/scl/fi/abc/menu.pdf", true],
    ["https://dropbox.com/s/abc", true],
    ["https://www.icloud.com/iclouddrive/abc", true],
    ["https://docs.google.com/forms/d/e/1a2b3c/viewform", false],
    ["https://example.com/drive.google.com/menu.pdf", false],
    ["https://notdropbox.com/", false],
  ])("%s: %s", (address, expected) => {
    expect(isSharedFile(address)).toBe(expected);
  });
});

describe("toReadableAddress", () => {
  it.each([
    [
      "https://example.com/%D9%82%D9%84%D9%85?q=%D8%A3#%D8%A8",
      "https://example.com/قلم?q=أ#ب",
    ],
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

describe("getAddressParts", () => {
  it("cuts an address only after its marks, and loses no character", () => {
    const address = "https://example.com/ar/menu-of-the-day/?table=12&lang=ar";
    expect(getAddressParts(address)).toEqual([
      "https://",
      "example.com/",
      "ar/",
      "menu-of-the-day/?",
      "table=12&",
      "lang=ar",
    ]);
    for (const text of [address, "", "?/&", "https://example.com/قلم/أحمر", "/a"]) {
      expect(getAddressParts(text).join("")).toBe(text);
    }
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
    "9660501234567",
    "966 050 123 4567",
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
    expect(parsePhone(OTHER_COUNTRY, "447700900123")).toMatchObject({
      number: "447700900123",
    });
  });

  it("does not read the start of a local number as the country code", () => {
    // An Egyptian number can start with 20 after the zero.
    expect(parsePhone("20", "0201234567")).toMatchObject({ number: "20201234567" });
  });

  it("tells when the length is not usual", () => {
    expect(parsePhone("966", "05012345")).toMatchObject({
      status: "ok",
      isUnusualLength: true,
    });
  });

  it.each(["abc", "123", "+", "0000", "1234567890123456"])("does not accept %j", (input) => {
    expect(parsePhone("966", input)).toEqual({ status: "invalid" });
  });

  it("has each calling code one time", () => {
    const codes = PHONE_COUNTRIES.map(({ code }) => code);
    expect(new Set(codes).size).toBe(codes.length);
  });
});

describe("getLocalPhoneCountry", () => {
  it.each([
    ["Asia/Riyadh", "966"],
    ["Asia/Dubai", "971"],
    ["Asia/Kuwait", "965"],
    ["Asia/Hebron", "970"],
    ["Africa/Cairo", "20"],
    ["Indian/Comoro", "269"],
    ["Europe/London", "966"],
    ["UTC", "966"],
  ])("selects in %s the country %s", (timeZone, code) => {
    expect(getLocalPhoneCountry(timeZone)).toBe(code);
  });

  it("knows a time zone of each country, by the name that browsers give", () => {
    for (const { code, timeZones } of PHONE_COUNTRIES) {
      expect(timeZones.length, code).toBeGreaterThan(0);
      for (const timeZone of timeZones) {
        const options = Intl.DateTimeFormat("en", { timeZone }).resolvedOptions();
        expect(options.timeZone).toBe(timeZone);
        expect(getLocalPhoneCountry(timeZone)).toBe(code);
      }
    }
  });
});

describe("withPhoneCountry", () => {
  it("does not change the country that the user selected", () => {
    const form = { ...EMPTY_FORM, phoneCountry: OTHER_COUNTRY };
    expect(withPhoneCountry(form)).toBe(form);
    expect(withPhoneCountry(EMPTY_FORM).phoneCountry).toBe(getLocalPhoneCountry());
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
      read("WHATSAPP", {
        ...EMPTY_FORM,
        phoneCountry: "966",
        phone: "0501234567",
        message: "أريد حجز طاولة",
      }),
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
    expect(read("WIFI", form)).toEqual({
      status: "invalid",
      problem: "wifi-password-missing",
    });
    expect(read("WIFI", { ...form, wifiPassword: "1234567" })).toEqual({
      status: "invalid",
      problem: "wifi-password-short",
    });
    expect(read("WIFI", { ...form, wifiPassword: "12345", wifiSecurity: "WEP" })).toBe(
      "WIFI:T:WEP;S:Cafe;P:12345;;",
    );
  });

  it("writes the Arabic digits of a Wi-Fi password as the network has them", () => {
    const form = { ...EMPTY_FORM, wifiName: "Cafe", wifiPassword: "قهوة" };
    expect(read("WIFI", { ...form, wifiPassword: "coffee١٢٣۴" })).toBe(
      "WIFI:T:WPA;S:Cafe;P:coffee1234;;",
    );
    // The page tells the user about this change.
    expect(readWifiPassword("coffee١٢٣")).toEqual({
      password: "coffee123",
      hasNewDigits: true,
    });
    expect(readWifiPassword("coffee123").hasNewDigits).toBe(false);
  });

  it.each(["قهوةالصباح", "coffee–123", "coffeeé123"])(
    "refuses the Wi-Fi password %s, which no network can have",
    (wifiPassword) => {
      expect(read("WIFI", { ...EMPTY_FORM, wifiName: "Cafe", wifiPassword })).toEqual({
        status: "invalid",
        problem: "wifi-password-letters",
      });
    },
  );

  it("removes hidden direction marks at the ends of the Wi-Fi fields, and no spaces", () => {
    const wifiName = `${RLM}مقهى الورد${RLM}`;
    expect(read("WIFI", { ...EMPTY_FORM, wifiName, wifiPassword: ` coffee123${RLM}` })).toBe(
      "WIFI:T:WPA;S:مقهى الورد;P: coffee123;;",
    );
    expect(trimDirectionMarks(`a${RLM}b ${RLM}`)).toBe(`a${RLM}b `);
  });

  it("asks for the country code of a number from another country", () => {
    const form = { ...EMPTY_FORM, phone: "05321234567", phoneCountry: OTHER_COUNTRY };
    expect(read("WHATSAPP", form)).toEqual({
      status: "invalid",
      problem: "phone-without-country-code",
    });
  });

  it("refuses a short link of this site only for an editable code", () => {
    const form = { ...EMPTY_FORM, link: "https://qr-anvil.com/r/abc12345" };
    expect(getFormContent("URL", form)).toMatchObject({ status: "ok" });
    expect(getFormContent("URL", form, true)).toEqual({
      status: "invalid",
      problem: "own-short-link",
    });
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

describe("the address of an editable code", () => {
  const edit = (address: string, changes: Partial<ContentForm>) => {
    const { type, form } = readDestination(address);
    return getDestinationAddress({ type, form: { ...form, ...changes } });
  };

  it.each([
    ["https://wa.me/966501234567", "966", "501234567", ""],
    [
      `https://wa.me/966501234567?text=${encodeURIComponent("السلام عليكم،\nأريد طلب 1+1 & قهوة")}`,
      "966",
      "501234567",
      "السلام عليكم،\nأريد طلب 1+1 & قهوة",
    ],
    ["https://wa.me/201001234567", "20", "1001234567", ""],
    ["https://wa.me/447700900123", OTHER_COUNTRY, "+447700900123", ""],
    // The first zero is too much, and the field shows the number as it is.
    ["https://wa.me/9660501234567", OTHER_COUNTRY, "+9660501234567", ""],
  ])("shows %s as a number and a message", (address, phoneCountry, phone, message) => {
    expect(readDestination(address)).toEqual({
      type: "WHATSAPP",
      form: { ...EMPTY_FORM, phoneCountry, phone, message },
    });
  });

  it("writes a new number or message with the rules of the generator", () => {
    const address = `https://wa.me/966501234567?text=${encodeURIComponent("أريد حجز طاولة")}`;
    expect(edit(address, {})).toBe(address);
    expect(edit(address, { phone: "٠٥٠١١١٢٢٣٣" })).toBe(
      address.replace("966501234567", "966501112233"),
    );
    expect(edit(address, { phoneCountry: "971" })).toBe(
      address.replace("966501234567", "971501234567"),
    );
    expect(edit(address, { message: "  " })).toBe("https://wa.me/966501234567");
    expect(edit(address, { phone: "abc" })).toBeNull();
    expect(edit(address, { phone: "" })).toBeNull();
  });

  it.each([
    "https://example.com/menu",
    "https://wa.me/message/ABCDEF123",
    "https://wa.me/966501234567?text=a&source=qr",
    "https://wa.me/966501234567?text=a&text=b",
    "https://wa.me/966501234567#a",
    "https://wa.me/966501234567?text=%C7%E1",
    "https://api.whatsapp.com/send?phone=966501234567",
    "https://example.com/966501234567",
  ])("keeps %s in one field", (address) => {
    const destination = readDestination(address);
    expect(destination).toEqual({ type: "URL", form: { ...EMPTY_FORM, link: address } });
    expect(getDestinationAddress(destination)).toBe(address);
  });

  it("shows and writes Arabic letters in an address", () => {
    const address = "https://example.com/%D9%82%D9%84%D9%85";
    expect(readDestination(address).form.link).toBe("https://example.com/قلم");
    expect(edit(address, { link: "example.com/قلم" })).toBe(address);
  });

  it("accepts a pasted WhatsApp address with a long Arabic message", () => {
    const address = `https://wa.me/966501234567?text=${encodeURIComponent("م".repeat(840))}`;
    expect(address.length).toBeGreaterThan(MAX_CONTENT_LENGTH);
    expect(edit("https://example.com", { link: address })).toBe(address);
  });

  it.each([
    "",
    "قائمة الطعام",
    "@salon.jeddah",
    `x.com/${"a".repeat(MAX_DESTINATION_LENGTH)}`,
    "https://qr-anvil.com/r/abc12345",
  ])("refuses a wrong address", (link) => {
    expect(edit("https://example.com", { link })).toBeNull();
  });
});

describe("problem texts", () => {
  it.each([
    ["phone-invalid", "966"],
    ["phone-without-country-code", OTHER_COUNTRY],
  ] as const)("gives an example that the field accepts: %s", (problem, country) => {
    const example = /[+\d]+/.exec(FORM_PROBLEM_TEXT[problem])?.[0] ?? "";
    expect(parsePhone(country, example)).toMatchObject({
      status: "ok",
      isUnusualLength: false,
    });
  });

  it.each([...Object.values(FORM_PROBLEM_TEXT), ...Object.values(COLOR_PROBLEM_TEXT)])(
    "is Arabic: %s",
    (text) => {
      expect(text).toMatch(/^[\u0600-\u06ff]/);
    },
  );
});

describe("getPresentType", () => {
  const CHAT = "https://wa.me/966501234567?text=Hi";
  const LINK = "https://example.com/menu";

  it.each([
    ["WHATSAPP", LINK, "URL"],
    ["WHATSAPP", CHAT, "WHATSAPP"],
    ["URL", CHAT, "WHATSAPP"],
    ["URL", LINK, "URL"],
    ["PDF", LINK, "PDF"],
    ["WHATSAPP", null, "WHATSAPP"],
  ] as const)("an editable code of type %s with %s: %s", (type, destinationUrl, present) => {
    expect(getPresentType({ type, isDirect: false, destinationUrl })).toBe(present);
  });

  it("does not change the type of a normal code", () => {
    const code = { type: "WHATSAPP", isDirect: true, destinationUrl: null } as const;
    expect(getPresentType(code)).toBe("WHATSAPP");
  });
});
