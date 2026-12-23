import { isWebAddress, MAX_CONTENT_LENGTH } from "@/lib/qr";
import { removeDirectionMarks } from "./input";

export type LinkProblem = "not-a-link" | "text-with-link" | "too-long";

export type LinkResult =
  | { status: "empty" }
  | { status: "ok"; address: string }
  | {
      status: "invalid";
      problem: LinkProblem;
      /** For "text-with-link": the address found in the text. */
      found?: string;
    };

const LINK_IN_TEXT = /https?:\/\/[^\s<>"«»،؛]+/i;
/** The URL parser accepts these marks as letters of a domain. */
const ARABIC_MARK_IN_HOST = /^https?:\/\/[^/?#]*[،؛؟]/i;
const IPV4 = /^\d{1,3}(?:\.\d{1,3}){3}$/;
/** A name with a dot and a last part of letters ("xn--" is its ASCII form). */
const FULL_DOMAIN = /^(?:[a-z0-9_-]+\.)+(?:[a-z]{2,}|xn--[a-z0-9-]+)\.?$/i;

/**
 * Reads the address that a user types or pastes. It adds a missing
 * "https://", and it writes an address with Arabic letters in its ASCII form,
 * because some QR readers do not open the other form. An ASCII address stays
 * as the user wrote it.
 */
export function parseLink(input: string, maxLength = MAX_CONTENT_LENGTH): LinkResult {
  // The comma of the sentence that the address was copied from.
  const text = removeDirectionMarks(input)
    .trim()
    .replace(/[،؛\s]+$/, "");
  if (!text) return { status: "empty" };

  // "https:/shop.com" and "https://https://shop.com" are typing errors of one
  // address.
  const scheme = /^(?:https?:\/*)*(https?):\/*/i.exec(text);
  const address = scheme
    ? `${scheme[1]}://${text.slice(scheme[0].length)}`
    : `https://${text}`;

  if (!isFullAddress(address, !scheme)) {
    const found = LINK_IN_TEXT.exec(text)?.[0].replace(/[.,!?؟)\]]+$/, "");
    return found && found !== text && isFullAddress(found, false)
      ? { status: "invalid", problem: "text-with-link", found }
      : { status: "invalid", problem: "not-a-link" };
  }

  const isPlain = /^[\x21-\x7e]+$/.test(address);
  const encoded = isPlain ? address : new URL(address).href;
  return encoded.length > maxLength
    ? { status: "invalid", problem: "too-long" }
    : { status: "ok", address: encoded };
}

function isFullAddress(address: string, isSchemeAdded: boolean): boolean {
  if (!isWebAddress(address) || ARABIC_MARK_IN_HOST.test(address)) return false;
  const { hostname, username, password } = new URL(address);
  // "name@shop.com" is an email address, not a link with a user name.
  if (isSchemeAdded && (username || password)) return false;
  // The URL parser reads "https://1.5" as 1.0.0.5, so an IP address must be
  // written in full.
  if (IPV4.test(hostname)) return address.includes(hostname);
  return FULL_DOMAIN.test(hostname) || (!isSchemeAdded && hostname.startsWith("["));
}

/** Encoded characters outside ASCII. */
const ENCODED_TEXT = /(?:%[89a-f][0-9a-f])+/gi;
/** No spaces, and no characters that a reader cannot see. */
const VISIBLE_TEXT = /^[\p{L}\p{M}\p{N}\p{P}\p{S}]+$/u;

/** The address with readable letters: "/%D9%82%D9%84%D9%85" becomes "/قلم".
 * `parseLink` makes the same address from it again. */
export function toReadableAddress(address: string): string {
  return address.replace(ENCODED_TEXT, (encoded) => {
    try {
      const text = decodeURIComponent(encoded);
      return VISIBLE_TEXT.test(text) ? text : encoded;
    } catch {
      return encoded;
    }
  });
}

/** The parts of an address, each with the mark at its end. Browsers do not
 * start a new line at these marks. */
export function getAddressParts(address: string): string[] {
  return address.match(/[^/?&]+[/?&]*|^[/?&]+/g) ?? [];
}
