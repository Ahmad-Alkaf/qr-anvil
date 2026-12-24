import { isOwnShortLink, MAX_CONTENT_LENGTH, type QRTypeValue } from "@/lib/qr";
import type { AccountPage } from "./account-page";
import { toLatinDigits, trimDirectionMarks } from "./input";
import { parseLink, type LinkProblem } from "./link";
import { getLocalPhoneCountry, OTHER_COUNTRY, parsePhone } from "./phone";

/** The types of the Arabic generator, in the sequence of the tabs. */
export const AR_QR_TYPES = ["URL", "WIFI", "WHATSAPP", "PLAIN_TEXT"] as const;
export type ArQRType = (typeof AR_QR_TYPES)[number] & QRTypeValue;

export type WifiSecurity = "WPA" | "WEP" | "nopass";

/** All fields stay when the user changes the type, so nothing is lost. */
export interface ContentForm {
  link: string;
  wifiName: string;
  wifiPassword: string;
  wifiSecurity: WifiSecurity;
  wifiHidden: boolean;
  /** Empty until the user selects one: see `withPhoneCountry`. */
  phoneCountry: string;
  phone: string;
  message: string;
  text: string;
}

export const EMPTY_FORM: ContentForm = {
  link: "",
  wifiName: "",
  wifiPassword: "",
  wifiSecurity: "WPA",
  wifiHidden: false,
  phoneCountry: "",
  phone: "",
  message: "",
  text: "",
};

/** The form with the country of the device while the user has not selected one.
 * The server does not know that country, so do not use it in the first render. */
export function withPhoneCountry(form: ContentForm): ContentForm {
  return form.phoneCountry ? form : { ...form, phoneCountry: getLocalPhoneCountry() };
}

export type FormProblem =
  | LinkProblem
  | "own-short-link"
  | "wifi-password-missing"
  | "wifi-password-short"
  | "wifi-password-letters"
  | "phone-invalid"
  | "phone-without-country-code";

export type FormContent =
  /** The user must still fill in a necessary field. */
  | { status: "empty" }
  /** `content` has the format of `buildQRData` and of the API. */
  | { status: "ok"; content: string }
  | { status: "invalid"; problem: FormProblem; found?: string; accounts?: AccountPage[] };

/** WPA and WPA2 passwords have 8 characters or more. */
const MIN_WPA_PASSWORD_LENGTH = 8;

export function getFormContent(
  type: ArQRType,
  form: ContentForm,
  isEditable = false,
  maxLength = MAX_CONTENT_LENGTH,
): FormContent {
  const result = readForm(type, form, maxLength);
  if (result.status !== "ok") return result;
  if (result.content.length > maxLength) {
    return { status: "invalid", problem: "too-long" };
  }
  // An editable code that opens itself never ends. A normal code can hold it.
  if (isEditable && type === "URL" && isOwnShortLink(result.content)) {
    return { status: "invalid", problem: "own-short-link" };
  }
  return result;
}

/**
 * The password as the network has it: a Wi-Fi password has only ASCII
 * characters. An Arabic keyboard types other digits, and the field shows only
 * dots, so the user cannot see it. The page tells the user about the change.
 */
export function readWifiPassword(value: string): { password: string; hasNewDigits: boolean } {
  const text = trimDirectionMarks(value);
  const password = toLatinDigits(text);
  return { password, hasNewDigits: password !== text };
}

const ASCII_TEXT = /^[\x20-\x7e]*$/;

function readForm(type: ArQRType, form: ContentForm, maxLength: number): FormContent {
  switch (type) {
    case "URL": {
      const link = parseLink(form.link, maxLength);
      return link.status === "ok" ? { status: "ok", content: link.address } : link;
    }
    case "WIFI": {
      const { wifiSecurity: encryption, wifiHidden: hidden } = form;
      const ssid = trimDirectionMarks(form.wifiName);
      if (!ssid.trim()) return { status: "empty" };
      const password =
        encryption === "nopass" ? "" : readWifiPassword(form.wifiPassword).password;
      if (encryption !== "nopass" && !password) {
        return { status: "invalid", problem: "wifi-password-missing" };
      }
      if (!ASCII_TEXT.test(password)) {
        return { status: "invalid", problem: "wifi-password-letters" };
      }
      if (encryption === "WPA" && password.length < MIN_WPA_PASSWORD_LENGTH) {
        return { status: "invalid", problem: "wifi-password-short" };
      }
      return { status: "ok", content: JSON.stringify({ ssid, password, encryption, hidden }) };
    }
    case "WHATSAPP": {
      const phone = parsePhone(form.phoneCountry, form.phone);
      if (phone.status === "empty") return phone;
      if (phone.status === "invalid") {
        const isOther = form.phoneCountry === OTHER_COUNTRY;
        const problem = isOther ? "phone-without-country-code" : "phone-invalid";
        return { status: "invalid", problem };
      }
      return {
        status: "ok",
        content: JSON.stringify({ phone: phone.number, message: form.message.trim() }),
      };
    }
    case "PLAIN_TEXT": {
      const text = form.text.trim();
      return text ? { status: "ok", content: text } : { status: "empty" };
    }
  }
}
