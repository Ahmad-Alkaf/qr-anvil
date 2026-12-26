import { toLatinDigits } from "@/lib/ar/input";
import { parseLink } from "@/lib/ar/link";

/** A link that starts with its scheme, also one of an app. */
const FULL_LINK = /^(?:https?:|[a-z][a-z0-9+.-]*:\/\/\S)/i;
/** The contents that a phone does not read as a text: an email, a call, a
 * Wi-Fi network, a contact, and so on. */
const PHONE_CODE =
  /^(?:(?:mailto|tel|smsto?|mmsto?|geo|facetime|wifi|mecard|matmsg):\S|begin:v(?:card|calendar|event)\b)/i;
/** These contents can have a text with commas and spaces. */
const TEXT_CODE = /^(?:mailto|smsto?|mmsto?):/i;
/** A code with fields. The last mark of a complete one is ";". */
const OPEN_FIELDS = /^(?:wifi|mecard|matmsg):.*[^;]$/i;
const CALL = /^tel:/i;
const PLACE = /^geo:/i;
const DOMAIN = /^(?:[a-z0-9-]+\.)+[a-z]{2,}(?:[:/?#]\S*)?$/i;

/** "Table 1 https://example.com": a name and a link with only a space between
 * them, or with a mark that is not the separator of the list. */
const NAME_THEN_LINK = /^(.*?[^\s:,;،؛|–—-])[\s:,;،؛|–—-]+(https?:\/\/\S+)$/i;

/** The address or the code in a cell. */
export interface FoundAddress {
  /** The text before a link in the same cell. */
  name: string;
  address: string;
  /** False for "example.com/menu", without "https://". */
  isFull: boolean;
}

export function findAddress(text: string): FoundAddress | null {
  if (FULL_LINK.test(text) || PHONE_CODE.test(text)) {
    return { name: "", address: text, isFull: true };
  }
  const parts = text.includes("://") ? NAME_THEN_LINK.exec(text) : null;
  if (parts) return { name: parts[1], address: parts[2], isFull: true };
  return isBareLink(text) ? { name: "", address: text, isFull: false } : null;
}

/** "menu.pdf" and "name@example.com" are not links. */
function isBareLink(text: string): boolean {
  return DOMAIN.test(text) && parseLink(text).status === "ok";
}

export function isPhoneCode(text: string): boolean {
  return PHONE_CODE.test(text);
}

/** "htps://example.com", "http//example.com", "www.example". */
const LINK_ERROR = /^(?:(?=[htps]*tp)[ht][htps]{1,6}\s?(?:[:;.]\s?\/|\/\/)|www\.)/i;

/** True for a text that is a link with a typing error. */
export function looksLikeWrongLink(text: string): boolean {
  return LINK_ERROR.test(text);
}

/** A link has its page after the domain. Only then it can have a comma. */
const HAS_PAGE = /^[a-z][a-z0-9+.-]*:\/\/[^/?#]+[/?#]|^[^/?#:]+[/?#]/i;
/** A percent sign in a link has two hexadecimal digits after it. */
const NOT_IN_LINK = /[\s"<>\\^`{|}]|%(?![0-9a-f]{2})/i;
const EMAIL = /^[^\s@/?#=&]+@[^\s@/?#=&]+\.[a-z]{2,}$/i;
/** "12/05/2026", "2026/05/12", and "2026-05-12". */
const DATE = /^(?:\d{1,2}\/\d{1,2}\/(?:\d{2}|\d{4})|\d{4}([/-])\d{1,2}\1\d{1,2})$/;
const PRICE = /^\p{Sc}\d|\d\p{Sc}$/u;
/** More digits, a pause, or an extension of a phone number. */
const MORE_OF_CALL = /^(?:[\d*#pw+().-]*|(?:ext|isub|phone-context)=\S+)$/i;
const NUMBER = /^-?\d+(?:\.\d+)?$/;

/**
 * True when `next`, the text between two separators, can be more of the
 * address before it: "https://example.com/red" and "blue". A date, a price, or
 * an email address is another column.
 */
export function canContinue(address: string, next: string): boolean {
  if (TEXT_CODE.test(address) || OPEN_FIELDS.test(address)) return true;
  if (CALL.test(address)) return MORE_OF_CALL.test(next);
  if (PLACE.test(address)) return NUMBER.test(next);
  if (PHONE_CODE.test(address)) return false;
  return (
    HAS_PAGE.test(address) &&
    !NOT_IN_LINK.test(next) &&
    !FULL_LINK.test(next) &&
    !PHONE_CODE.test(next) &&
    !EMAIL.test(next) &&
    !DATE.test(toLatinDigits(next)) &&
    !PRICE.test(next)
  );
}
