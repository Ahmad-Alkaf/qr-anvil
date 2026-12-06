import type { QRTypeValue } from "./qr";

/**
 * A visitor who chooses Tracked mode must sign in first. The sign-in leaves
 * the page (Clerk, and Google for a Google sign-in), so the generator keeps
 * the type and the content in sessionStorage and shows them again when the
 * visitor comes back. Without this, the visitor comes back to an empty
 * generator in Direct mode and must start again.
 */
export const TRACKED_DRAFT_KEY = "qr-anvil:tracked-draft";

/** An older draft is not shown again: the visitor did not come back from the sign-in. */
export const TRACKED_DRAFT_MAX_AGE_MS = 30 * 60 * 1000;

/** Same limit as `qrGenerateSchema` (content). */
const MAX_DRAFT_CONTENT_LENGTH = 4000;

/**
 * Trackable types whose content is one text value, so their field can show
 * it again. An anonymous visitor can only use URL; PDF has one field too.
 */
const RESTORABLE_TYPES: ReadonlySet<QRTypeValue> = new Set<QRTypeValue>([
  "URL",
  "PDF",
]);

export interface TrackedDraft {
  type: QRTypeValue;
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

export function saveTrackedDraft(
  storage: DraftStorage,
  draft: TrackedDraft,
  now = Date.now(),
) {
  if (!RESTORABLE_TYPES.has(draft.type)) return;
  if (!draft.content || draft.content.length > MAX_DRAFT_CONTENT_LENGTH) return;
  try {
    storage.setItem(
      TRACKED_DRAFT_KEY,
      JSON.stringify({ type: draft.type, content: draft.content, savedAt: now }),
    );
  } catch {
    // Without storage the sign-in still works; the visitor enters the content again.
  }
}

/** Reads and removes the draft, so it is shown again only one time. */
export function takeTrackedDraft(
  storage: DraftStorage,
  now = Date.now(),
): TrackedDraft | null {
  let raw: string | null;
  try {
    raw = storage.getItem(TRACKED_DRAFT_KEY);
    if (raw !== null) storage.removeItem(TRACKED_DRAFT_KEY);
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
  const { type, content, savedAt } = value as Record<string, unknown>;
  if (typeof type !== "string" || !RESTORABLE_TYPES.has(type as QRTypeValue)) {
    return null;
  }
  if (
    typeof content !== "string" ||
    !content ||
    content.length > MAX_DRAFT_CONTENT_LENGTH
  ) {
    return null;
  }
  if (
    typeof savedAt !== "number" ||
    savedAt > now ||
    now - savedAt > TRACKED_DRAFT_MAX_AGE_MS
  ) {
    return null;
  }
  return { type: type as QRTypeValue, content };
}

/**
 * The sign-in link of the generator. Clerk sends the visitor to `redirect_url`
 * after the sign-in (and keeps it on the "Sign up" link); without it the
 * visitor goes to "/", which is wrong for the type pages.
 */
export function getGeneratorSignInHref(pathname: string | null) {
  // Only a path on this site ("//host" would be another site).
  const path = pathname && /^\/(?!\/)/.test(pathname) ? pathname : "/";
  return `/sign-in?redirect_url=${encodeURIComponent(`${path}#generator`)}`;
}
