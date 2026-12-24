import { buildQRData, MAX_DESTINATION_LENGTH, type QRTypeValue } from "@/lib/qr";
import { EMPTY_FORM, getFormContent, type ContentForm, type FormContent } from "./form";
import { toReadableAddress } from "./link";
import { OTHER_COUNTRY, parsePhone, PHONE_COUNTRIES } from "./phone";

/** The address of an editable code, in the fields of the generator. */
export interface Destination {
  type: "URL" | "WHATSAPP";
  form: ContentForm;
}

/** A WhatsApp chat gets its number and its message. Each other address stays
 * one address. */
export function readDestination(address: string): Destination {
  const chat = readChat(address);
  return chat
    ? { type: "WHATSAPP", form: { ...EMPTY_FORM, ...chat } }
    : { type: "URL", form: { ...EMPTY_FORM, link: toReadableAddress(address) } };
}

/** The type for the labels of a saved code. The owner of an editable code can
 * replace a WhatsApp chat with a link, or a link with a chat, and the stored
 * type does not change. */
export function getPresentType(code: {
  type: QRTypeValue;
  isDirect: boolean;
  destinationUrl: string | null;
}): QRTypeValue {
  const { type, isDirect, destinationUrl } = code;
  const canChange = type === "URL" || type === "WHATSAPP";
  return isDirect || !destinationUrl || !canChange
    ? type
    : readDestination(destinationUrl).type;
}

/** Checks the fields with the rules of the generator. */
export function getDestinationContent({ type, form }: Destination): FormContent {
  // A code holds only its short link, so the address can be longer than the
  // content of a new code.
  return getFormContent(type, form, true, MAX_DESTINATION_LENGTH);
}

/** The address of the fields, or null when they are not correct. */
export function getDestinationAddress(destination: Destination): string | null {
  const content = getDestinationContent(destination);
  return content.status === "ok" ? buildQRData(destination.type, content.content) : null;
}

/** Reads "https://wa.me/<number>?text=<message>". Null for another address,
 * also for one with a part that the two fields would lose. */
function readChat(
  address: string,
): Pick<ContentForm, "phoneCountry" | "phone" | "message"> | null {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return null;
  }
  const number = /^\/(\d{8,15})$/.exec(url.pathname)?.[1];
  const message = url.searchParams.get("text") ?? "";
  const hasOtherParts =
    url.port !== "" ||
    url.hash !== "" ||
    [...url.searchParams.keys()].join() !== (url.searchParams.has("text") ? "text" : "") ||
    // The message is not UTF-8.
    message.includes("\ufffd");
  if (url.hostname !== "wa.me" || !number || hasOtherParts) return null;

  const country = PHONE_COUNTRIES.find(({ code }) => number.startsWith(code));
  if (country) {
    const phone = number.slice(country.code.length);
    const result = parsePhone(country.code, phone);
    if (result.status === "ok" && result.number === number) {
      return { phoneCountry: country.code, phone, message };
    }
  }
  return { phoneCountry: OTHER_COUNTRY, phone: `+${number}`, message };
}
