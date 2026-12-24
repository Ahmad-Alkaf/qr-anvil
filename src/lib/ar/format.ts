import { SITE_URL } from "@/lib/constants";
import { buildQRData, type QRTypeValue } from "@/lib/qr";
import { toReadableAddress } from "./link";

/** Arabic text, with the digits and the calendar that people use for links
 * and prices in all Arab countries. */
export const AR_LOCALE = "ar-u-ca-gregory-nu-latn";

const TYPE_NAMES: Record<QRTypeValue, string> = {
  URL: "رابط",
  WIFI: "واي فاي",
  VCARD: "جهة اتصال",
  EMAIL: "بريد إلكتروني",
  SMS: "رسالة SMS",
  WHATSAPP: "واتساب",
  PDF: "ملف PDF",
  PLAIN_TEXT: "نص",
};

export function getTypeName(type: QRTypeValue): string {
  return TYPE_NAMES[type];
}

/** The name of a code that the user gave no name. */
export function getDefaultCodeName(type: QRTypeValue): string {
  return `باركود ${TYPE_NAMES[type]}`;
}

const pluralRules = new Intl.PluralRules(AR_LOCALE);

export function formatScanCount(count: number): string {
  switch (pluralRules.select(count)) {
    case "zero":
      return "لا توجد مسحات";
    case "one":
      return "مسحة واحدة";
    case "two":
      return "مسحتان";
    case "few":
      return `${formatNumber(count)} مسحات`;
    default:
      return `${formatNumber(count)} مسحة`;
  }
}

const numberFormat = new Intl.NumberFormat(AR_LOCALE);

export function formatNumber(value: number): string {
  return numberFormat.format(value);
}

/** Without a time zone it uses the one of the device. */
export function formatDate(date: Date, timeZone?: string): string {
  return new Intl.DateTimeFormat(AR_LOCALE, { dateStyle: "long", timeZone }).format(date);
}

const regionNames = new Intl.DisplayNames(AR_LOCALE, { type: "region" });
const COUNTRY_NAMES: Record<string, string> = {
  IL: "فلسطين المحتلة",
  PS: "فلسطين",
};

/** The Arabic name for a country code of a scan ("SA"), or null. */
export function getCountryName(code: string | null): string | null {
  if (!code) return null;
  if (COUNTRY_NAMES[code]) return COUNTRY_NAMES[code];
  try {
    return regionNames.of(code) ?? code;
  } catch {
    return code;
  }
}

const DEVICE_NAMES: Record<string, string> = {
  Mobile: "جوال",
  Desktop: "كمبيوتر",
};

/** The Arabic name of the device of a scan, or null. */
export function getDeviceName(device: string | null): string | null {
  return device && (DEVICE_NAMES[device] ?? device);
}

export interface CodeSummary {
  text: string;
  /** An address or a number: it keeps its left-to-right direction. */
  isAddress: boolean;
}

/** One line that tells what a saved code does. It never shows a password. */
export function summarizeCode(code: {
  type: QRTypeValue;
  content: string;
  isDirect: boolean;
  destinationUrl: string | null;
}): CodeSummary {
  if (!code.isDirect) return { text: code.destinationUrl ?? "", isAddress: true };

  const fields = readFields(code.content);
  switch (code.type) {
    case "URL":
    case "PDF":
      return { text: code.content, isAddress: true };
    case "WHATSAPP":
      return { text: buildQRData(code.type, code.content), isAddress: true };
    case "WIFI":
      return { text: `شبكة: ${fields.ssid ?? ""}`, isAddress: false };
    case "VCARD":
      return {
        text: [fields.firstName, fields.lastName].filter(Boolean).join(" "),
        isAddress: false,
      };
    case "EMAIL":
      return { text: fields.email ?? code.content, isAddress: true };
    case "SMS":
      return { text: fields.phone ?? code.content, isAddress: true };
    case "PLAIN_TEXT":
      return { text: code.content, isAddress: false };
  }
}

function readFields(content: string): Record<string, string | undefined> {
  try {
    const value: unknown = JSON.parse(content);
    if (!value || typeof value !== "object") return {};
    return Object.fromEntries(
      Object.entries(value).filter(([, field]) => typeof field === "string"),
    );
  } catch {
    return {};
  }
}

/** A readable address without the parts that each address has. */
export function shortenAddress(address: string): string {
  return toReadableAddress(address)
    .replace(/^https?:\/\/(?:www\.)?/i, "")
    .replace(/\/$/, "");
}

/** An example of the short link of an editable code, for the preview. */
export const SAMPLE_SHORT_LINK = `${SITE_URL}/r/example1`;
