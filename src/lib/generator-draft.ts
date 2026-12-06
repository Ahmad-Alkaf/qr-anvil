import { QR_TYPES, type QRTypeValue } from "./qr";

/**
 * Some generator actions need a sign-in (Tracked mode, the types other than
 * URL, SVG and PDF downloads). The sign-in leaves the page (Clerk, and Google
 * for a Google sign-in), so the generator keeps its input in sessionStorage
 * and shows it again when the visitor comes back to the same page. Without
 * this, the visitor comes back to an empty generator in Direct mode and must
 * start again.
 */
export const GENERATOR_DRAFT_KEY = "qr-anvil:generator-draft";

/** An older draft is not shown again: the visitor did not come back from the sign-in. */
export const GENERATOR_DRAFT_MAX_AGE_MS = 30 * 60 * 1000;

/** Same limit as `qrGenerateSchema` (content). */
const MAX_DRAFT_CONTENT_LENGTH = 4000;

/**
 * Types whose content is one text value, so their field can show it again.
 * The fields of the other types (Wi-Fi, vCard, Email, SMS, WhatsApp) keep
 * their own state in several inputs, so for them only the type and the mode
 * come back.
 */
const CONTENT_TYPES: ReadonlySet<QRTypeValue> = new Set<QRTypeValue>([
  "URL",
  "PDF",
  "PLAIN_TEXT",
]);

/** The device clock can move back a little (a time correction) during the sign-in. */
const CLOCK_TOLERANCE_MS = 60_000;

export interface GeneratorDraft {
  /** The page of the generator; the draft comes back only on this page. */
  path: string;
  type: QRTypeValue;
  isDirect: boolean;
  /** Empty for the types whose content cannot come back. */
  content: string;
}

type DraftStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** sessionStorage, or null when the browser blocks it (the access can throw). */
export function getSessionStorage(): DraftStorage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function isQRType(value: unknown): value is QRTypeValue {
  return (
    typeof value === "string" && (QR_TYPES as readonly string[]).includes(value)
  );
}

function keepableContent(type: QRTypeValue, content: string) {
  return CONTENT_TYPES.has(type) && content.length <= MAX_DRAFT_CONTENT_LENGTH
    ? content
    : "";
}

/** Saves the draft and replaces an older one. */
export function saveGeneratorDraft(
  storage: DraftStorage,
  draft: GeneratorDraft,
  now = Date.now(),
) {
  try {
    storage.setItem(
      GENERATOR_DRAFT_KEY,
      JSON.stringify({
        path: draft.path,
        type: draft.type,
        isDirect: draft.isDirect,
        content: keepableContent(draft.type, draft.content),
        savedAt: now,
      }),
    );
  } catch {
    // Without storage the sign-in still works; the visitor enters the input again.
  }
}

/**
 * Reads and removes the draft, so it comes back only one time. Returns null
 * when the draft is from another page, too old, or not valid.
 */
export function takeGeneratorDraft(
  storage: DraftStorage,
  path: string,
  now = Date.now(),
): GeneratorDraft | null {
  let raw: string | null;
  try {
    raw = storage.getItem(GENERATOR_DRAFT_KEY);
    if (raw !== null) storage.removeItem(GENERATOR_DRAFT_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;

  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object") return null;
  const draft = value as Record<string, unknown>;
  if (draft.path !== path || !isQRType(draft.type)) return null;
  if (typeof draft.isDirect !== "boolean" || typeof draft.content !== "string") {
    return null;
  }
  if (
    typeof draft.savedAt !== "number" ||
    draft.savedAt > now + CLOCK_TOLERANCE_MS ||
    now - draft.savedAt > GENERATOR_DRAFT_MAX_AGE_MS
  ) {
    return null;
  }
  return {
    path,
    type: draft.type,
    isDirect: draft.isDirect,
    content: keepableContent(draft.type, draft.content),
  };
}

/**
 * Only a path on this site, else "/". "//host" and "/\\host" would be
 * another site (browsers read a backslash as a slash).
 */
export function getGeneratorPath(pathname: string | null) {
  return pathname && /^\/(?![/\\])/.test(pathname) ? pathname : "/";
}

/**
 * The sign-in link of the generator. Clerk sends the visitor to `redirect_url`
 * after the sign-in (and keeps it on the "Sign up" link). Without it the
 * visitor goes to "/": @clerk/nextjs 7 does not read NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL
 * (checked on qr-anvil.com on 2026-12-07).
 */
export function getGeneratorSignInHref(pathname: string | null) {
  return `/sign-in?redirect_url=${encodeURIComponent(`${getGeneratorPath(pathname)}#generator`)}`;
}
