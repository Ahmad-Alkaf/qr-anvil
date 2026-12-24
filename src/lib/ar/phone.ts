import { removeDirectionMarks, toLatinDigits } from "./input";

export interface PhoneCountry {
  /** International calling code, without "+". */
  code: string;
  name: string;
  /** The usual number of digits after the calling code. */
  digits: readonly number[];
  /** The IANA names, as browsers give them. */
  timeZones: readonly string[];
}

export const PHONE_COUNTRIES: readonly PhoneCountry[] = [
  { code: "966", name: "السعودية", digits: [9], timeZones: ["Asia/Riyadh"] },
  { code: "971", name: "الإمارات", digits: [8, 9], timeZones: ["Asia/Dubai"] },
  { code: "965", name: "الكويت", digits: [8], timeZones: ["Asia/Kuwait"] },
  { code: "974", name: "قطر", digits: [8], timeZones: ["Asia/Qatar"] },
  { code: "973", name: "البحرين", digits: [8], timeZones: ["Asia/Bahrain"] },
  { code: "968", name: "عُمان", digits: [8], timeZones: ["Asia/Muscat"] },
  { code: "967", name: "اليمن", digits: [9], timeZones: ["Asia/Aden"] },
  { code: "20", name: "مصر", digits: [9, 10], timeZones: ["Africa/Cairo"] },
  { code: "962", name: "الأردن", digits: [8, 9], timeZones: ["Asia/Amman"] },
  { code: "970", name: "فلسطين", digits: [8, 9], timeZones: ["Asia/Gaza", "Asia/Hebron"] },
  { code: "961", name: "لبنان", digits: [7, 8], timeZones: ["Asia/Beirut"] },
  { code: "963", name: "سوريا", digits: [9], timeZones: ["Asia/Damascus"] },
  { code: "964", name: "العراق", digits: [10], timeZones: ["Asia/Baghdad"] },
  { code: "249", name: "السودان", digits: [9], timeZones: ["Africa/Khartoum"] },
  { code: "218", name: "ليبيا", digits: [9], timeZones: ["Africa/Tripoli"] },
  { code: "216", name: "تونس", digits: [8], timeZones: ["Africa/Tunis"] },
  { code: "213", name: "الجزائر", digits: [8, 9], timeZones: ["Africa/Algiers"] },
  { code: "212", name: "المغرب", digits: [9], timeZones: ["Africa/Casablanca"] },
  { code: "222", name: "موريتانيا", digits: [8], timeZones: ["Africa/Nouakchott"] },
  { code: "252", name: "الصومال", digits: [7, 8, 9], timeZones: ["Africa/Mogadishu"] },
  { code: "253", name: "جيبوتي", digits: [8], timeZones: ["Africa/Djibouti"] },
  { code: "269", name: "جزر القمر", digits: [7], timeZones: ["Indian/Comoro"] },
];

/** The user types the full international number. */
export const OTHER_COUNTRY = "other";
export const FULL_NUMBER_EXAMPLE = "+905012345678";

const DEFAULT_PHONE_COUNTRY = "966";

/**
 * The country that the page selects first. The numbers of some countries have
 * the same length, so with a wrong country a local number opens the chat of
 * another person, and nothing shows it.
 */
export function getLocalPhoneCountry(
  timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone,
): string {
  const country = PHONE_COUNTRIES.find(({ timeZones }) => timeZones.includes(timeZone));
  return country?.code ?? DEFAULT_PHONE_COUNTRY;
}

export type PhoneResult =
  | { status: "empty" }
  | {
      status: "ok";
      /** The full international number, digits only (the form of wa.me). */
      number: string;
      /** The number does not have the usual length for its country. */
      isUnusualLength: boolean;
    }
  | { status: "invalid" };

// ITU-T E.164: 15 digits at most. The shortest full numbers have 8.
const MIN_DIGITS = 8;
const MAX_DIGITS = 15;

/**
 * The international number for a WhatsApp link. A user writes a number in many
 * ways: 0501234567, 501234567, 966501234567, 9660501234567, +966 50 123 4567,
 * 00966…, and with Arabic digits. A wrong form gives a code that opens no chat.
 */
export function parsePhone(countryCode: string, input: string): PhoneResult {
  const text = toLatinDigits(removeDirectionMarks(input)).trim();
  if (!text) return { status: "empty" };
  // A "+" can be at the end when a number is copied from right-to-left text.
  const hasPlus = /^\+|\+$/.test(text);
  const digits = text.replace(/^\+|\+$/, "").replace(/[\s().\-/]/g, "");
  if (!/^\d+$/.test(digits)) return { status: "invalid" };

  const country = PHONE_COUNTRIES.find(({ code }) => code === countryCode);
  let number: string;
  if (hasPlus) number = digits;
  else if (digits.startsWith("00")) number = digits.slice(2);
  else if (!country) number = digits;
  else {
    const local = digits.replace(/^0+/, "");
    number = hasCountryCode(local, country) ? local : country.code + local;
  }
  // "+966 0501234567": the zero is only for calls inside the country.
  const target = PHONE_COUNTRIES.find(({ code }) => number.startsWith(code));
  if (target && number.startsWith(`${target.code}0`)) {
    number = target.code + number.slice(target.code.length).replace(/^0+/, "");
  }

  if (number.length < MIN_DIGITS || number.length > MAX_DIGITS || number.startsWith("0")) {
    return { status: "invalid" };
  }
  return {
    status: "ok",
    number,
    isUnusualLength: !!target && !target.digits.includes(number.length - target.code.length),
  };
}

/** True for "966501234567" and "9660501234567" when the country is 966, but not
 * for a local number that starts with the same digits. */
function hasCountryCode(digits: string, { code, digits: lengths }: PhoneCountry) {
  return (
    digits.startsWith(code) &&
    !lengths.includes(digits.length) &&
    lengths.includes(digits.slice(code.length).replace(/^0+/, "").length)
  );
}
