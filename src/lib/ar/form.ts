import { MAX_CONTENT_LENGTH, type QRTypeValue } from "@/lib/qr";
import { parseLink, type LinkProblem } from "./link";
import { DEFAULT_PHONE_COUNTRY, parsePhone } from "./phone";

/** The types of the Arabic generator, in the sequence of the tabs. */
export const AR_QR_TYPES = ["URL", "WIFI", "WHATSAPP", "PLAIN_TEXT"] as const;
export type ArQRType = (typeof AR_QR_TYPES)[number] & QRTypeValue;

export const WIFI_SECURITY_TYPES = ["WPA", "WEP", "nopass"] as const;
export type WifiSecurity = (typeof WIFI_SECURITY_TYPES)[number];

/** All fields stay when the user changes the type, so nothing is lost. */
export interface ContentForm {
  link: string;
  wifiName: string;
  wifiPassword: string;
  wifiSecurity: WifiSecurity;
  wifiHidden: boolean;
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
  phoneCountry: DEFAULT_PHONE_COUNTRY,
  phone: "",
  message: "",
  text: "",
};

export type FormProblem =
  LinkProblem | "wifi-password-missing" | "wifi-password-short" | "phone-invalid";

export type FormContent =
  /** The user must still fill in a necessary field. */
  | { status: "empty" }
  /** `content` has the format of `buildQRData` and of the API. */
  | { status: "ok"; content: string }
  | { status: "invalid"; problem: FormProblem; found?: string };

/** WPA and WPA2 passwords have 8 characters or more. */
const MIN_WPA_PASSWORD_LENGTH = 8;

export function getFormContent(type: ArQRType, form: ContentForm): FormContent {
  const result = readForm(type, form);
  return result.status === "ok" && result.content.length > MAX_CONTENT_LENGTH
    ? { status: "invalid", problem: "too-long" }
    : result;
}

function readForm(type: ArQRType, form: ContentForm): FormContent {
  switch (type) {
    case "URL": {
      const link = parseLink(form.link);
      return link.status === "ok" ? { status: "ok", content: link.address } : link;
    }
    case "WIFI": {
      const { wifiName: ssid, wifiSecurity: encryption, wifiHidden: hidden } = form;
      if (!ssid.trim()) return { status: "empty" };
      const password = encryption === "nopass" ? "" : form.wifiPassword;
      if (encryption !== "nopass" && !password) {
        return { status: "invalid", problem: "wifi-password-missing" };
      }
      if (encryption === "WPA" && password.length < MIN_WPA_PASSWORD_LENGTH) {
        return { status: "invalid", problem: "wifi-password-short" };
      }
      return { status: "ok", content: JSON.stringify({ ssid, password, encryption, hidden }) };
    }
    case "WHATSAPP": {
      const phone = parsePhone(form.phoneCountry, form.phone);
      if (phone.status === "empty") return phone;
      if (phone.status === "invalid") return { status: "invalid", problem: "phone-invalid" };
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
