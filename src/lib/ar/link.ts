import { isWebAddress, MAX_CONTENT_LENGTH } from "@/lib/qr";
import { VALID_DOMAIN } from "@/lib/url-input";
import { removeDirectionMarks } from "./input";

export type LinkProblem = "not-a-link" | "text-with-link" | "account-name" | "too-long";

export type LinkResult =
  | { status: "empty" }
  | { status: "ok"; address: string }
  | {
      status: "invalid";
      problem: LinkProblem;
      /** The address that the user can want: the one in the text, or the page of
       * the account name. */
      found?: string;
    };

/** The marks that end a word of a text, and that no address has. */
const WORD_END = /[\s<>"«»،؛]+/;
/** "example.com/menu", without "https://". */
const DOMAIN_FIRST = /^(?:[a-z0-9-]+\.)+[a-z]{2,}(?:[:/?#]|$)/i;
/** An Instagram name has 30 letters, digits, "_", and single dots at most. */
const INSTAGRAM_NAME = /^@(?=\S{1,30}(?:\s|$))([a-z0-9_]+(?:\.[a-z0-9_]+)*)(?:\s|$)/i;
/** "name@shop.com" is an email address. The URL parser accepts it with
 * "https://", and it reads the Arabic marks as letters of a domain. */
const WRONG_MARK_IN_HOST = /^https?:\/\/[^/?#]*[@،؛؟]/i;
const IPV4 = /^\d{1,3}(?:\.\d{1,3}){3}$/;
/** The last part of a domain with other letters, in its ASCII form. */
const ENCODED_LAST_PART = /\.xn--[a-z0-9-]+$/;

/**
 * Reads the address that a user types or pastes. It adds a missing
 * "https://", and it writes an address with Arabic letters in its ASCII form,
 * because some QR readers do not open the other form. An ASCII address stays
 * as the user wrote it.
 */
export function parseLink(input: string, maxLength = MAX_CONTENT_LENGTH): LinkResult {
  const text = removeDirectionMarks(input)
    .trim()
    // The comma of the sentence that the address was copied from, and its full
    // stop after a domain. A path can have a dot at its end.
    .replace(/[،؛\s]+$/, "")
    .replace(/^((?:https?:\/*)*[^/?#]+?)\.+$/i, "$1");
  if (!text) return { status: "empty" };

  // "https:/shop.com" and "https://https://shop.com" are typing errors of one
  // address.
  const scheme = /^(?:https?:\/*)*(https?):\/*/i.exec(text);
  const rest = scheme ? text.slice(scheme[0].length) : text;
  if (rest.startsWith("@")) {
    const name = INSTAGRAM_NAME.exec(rest)?.[1];
    return {
      status: "invalid",
      problem: "account-name",
      found: name && `https://www.instagram.com/${name}`,
    };
  }

  const address = `${scheme?.[1] ?? "https"}://${rest}`;
  if (!isFullAddress(address)) {
    const found = findAddress(text);
    return found && found !== text
      ? { status: "invalid", problem: "text-with-link", found }
      : { status: "invalid", problem: "not-a-link" };
  }

  const isPlain = /^[\x21-\x7e]+$/.test(address);
  const encoded = isPlain ? address : new URL(address).href;
  return encoded.length > maxLength
    ? { status: "invalid", problem: "too-long" }
    : { status: "ok", address: encoded };
}

/** The first address in a longer text. One with "https://" goes first. */
function findAddress(text: string): string | undefined {
  const words = text
    .split(WORD_END)
    // The label before an address ("الموقع:example.com"), and the marks after it.
    .map((word) => word.replace(/^[^a-z0-9@]+|[.,!?؟)\]]+$/gi, ""));
  const full = words.map((word) => /https?:\/\/.+/i.exec(word)?.[0] ?? "");
  const short = words.filter((word) => DOMAIN_FIRST.test(word)).map((word) => `https://${word}`);
  return [...full, ...short].find(isFullAddress);
}

/** True for an address that can exist. The rule for a domain is the one of the
 * English pages, but here a domain with Arabic letters is also correct, and an
 * IP address, for example of a menu in the network of a shop. */
function isFullAddress(address: string): boolean {
  if (!isWebAddress(address) || WRONG_MARK_IN_HOST.test(address)) return false;
  const { hostname } = new URL(address);
  // The URL parser reads "https://1.5" as 1.0.0.5, so an IP address must be
  // written in full.
  if (IPV4.test(hostname)) return address.includes(hostname);
  return VALID_DOMAIN.test(hostname.replace(ENCODED_LAST_PART, ".com"));
}

/** Services where a file is private until its owner changes that. */
const FILE_HOSTS = new Set([
  "drive.google.com",
  "docs.google.com",
  "onedrive.live.com",
  "1drv.ms",
  "www.dropbox.com",
  "dropbox.com",
  "www.icloud.com",
]);

/** True for a file that can be private. A Google form is for all people. */
export function isSharedFile(address: string): boolean {
  const { hostname, pathname } = new URL(address);
  return FILE_HOSTS.has(hostname) && !pathname.startsWith("/forms/");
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
