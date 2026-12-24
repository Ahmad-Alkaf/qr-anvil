import { z } from "zod";
import {
  CORNER_DOT_TYPES,
  CORNER_SQUARE_TYPES,
  DEFAULT_LOGO_MARGIN,
  DEFAULT_LOGO_OVERSCAN,
  DEFAULT_LOGO_SIZE,
  DOT_TYPES,
  LOGO_MARGIN_MAX,
  LOGO_MARGIN_MIN,
  LOGO_OVERSCAN_MAX,
  LOGO_OVERSCAN_MIN,
  LOGO_SIZE_MAX,
  LOGO_SIZE_MIN,
  TRACKABLE_TYPES,
  qrGenerateSchema,
} from "@/lib/qr";
import type { getSessionStorage } from "@/lib/generator-draft";
import { AR_QR_TYPES, EMPTY_FORM, type ContentForm } from "./form";

const hexColor = z.string().regex(/^#[0-9a-f]{6}$/);

const designSchema = z.object({
  foreground: hexColor,
  background: hexColor,
  isTransparent: z.boolean(),
  dotType: z.enum(DOT_TYPES),
  cornerSquareType: z.enum(CORNER_SQUARE_TYPES),
  cornerDotType: z.enum(CORNER_DOT_TYPES),
  errorCorrection: z.enum(["L", "M", "Q", "H"]),
  logoSize: z.number().min(LOGO_SIZE_MIN).max(LOGO_SIZE_MAX),
  logoMargin: z.number().min(LOGO_MARGIN_MIN).max(LOGO_MARGIN_MAX),
  logoOverscan: z.number().min(LOGO_OVERSCAN_MIN).max(LOGO_OVERSCAN_MAX),
});

const logoSchema = z.object({
  name: z.string(),
  // The checked data: URL of the API, so a draft cannot name another image.
  image: qrGenerateSchema.shape.logoUrl.unwrap().unwrap(),
});

/**
 * The part of the work that a draft keeps. It has no Wi-Fi fields: a Wi-Fi
 * code needs no sign-in, and a password must not stay in the browser.
 */
const savedWorkSchema = z.object({
  type: z.enum(AR_QR_TYPES),
  isEditable: z.boolean(),
  form: z.object({
    link: z.string(),
    phoneCountry: z.string(),
    phone: z.string(),
    message: z.string(),
    text: z.string(),
  }),
  design: designSchema,
  logo: logoSchema.nullable(),
});

export type Design = z.infer<typeof designSchema>;
export type Logo = z.infer<typeof logoSchema>;
/** All that the user can enter in the generator. */
export interface GeneratorWork extends z.infer<typeof savedWorkSchema> {
  form: ContentForm;
}

export const DEFAULT_DESIGN: Design = {
  foreground: "#000000",
  background: "#ffffff",
  isTransparent: false,
  dotType: "square",
  cornerSquareType: "square",
  cornerDotType: "square",
  errorCorrection: "M",
  logoSize: DEFAULT_LOGO_SIZE,
  logoMargin: DEFAULT_LOGO_MARGIN,
  logoOverscan: DEFAULT_LOGO_OVERSCAN,
};

export const EMPTY_WORK: GeneratorWork = {
  type: "URL",
  isEditable: false,
  form: EMPTY_FORM,
  design: DEFAULT_DESIGN,
  logo: null,
};

/** The work with another logo, or without one. The logo covers a part of the
 * code, so it needs the highest error correction level. */
export function withLogo(work: GeneratorWork, logo: Logo | null): GeneratorWork {
  return { ...work, logo, design: { ...work.design, errorCorrection: logo ? "H" : "M" } };
}

/**
 * The sign-in leaves the page, so the generator keeps its work in
 * sessionStorage: the browser deletes it when the user closes the tab. The
 * English generator has its own key and format (`lib/generator-draft.ts`).
 */
export const AR_DRAFT_KEY = "qr-anvil:ar-draft";
export const AR_DRAFT_MAX_AGE_MS = 30 * 60 * 1000;
/** The device clock can move back a little during the sign-in. */
const CLOCK_TOLERANCE_MS = 60_000;

/** The Clerk ID of the user, null when nobody is signed in, and undefined
 * until Clerk answers. */
export type UserId = string | null | undefined;

const draftSchema = z.object({
  savedAt: z.number(),
  /** The signed-in user who made the work, or null. */
  owner: z.string().nullable(),
  work: savedWorkSchema,
});

export type DraftStorage = NonNullable<ReturnType<typeof getSessionStorage>>;

export function saveDraft(
  storage: DraftStorage,
  work: GeneratorWork,
  userId: UserId,
  now = Date.now(),
) {
  // Keeps only the fields of the schema.
  const saved = savedWorkSchema.safeParse(work).data;
  // Nothing to keep. An older draft goes away too: the user removed the work.
  if (!saved || JSON.stringify(saved) === JSON.stringify(savedWorkSchema.parse(EMPTY_WORK))) {
    clearDraft(storage);
    return;
  }
  try {
    storage.setItem(
      AR_DRAFT_KEY,
      JSON.stringify({ savedAt: now, owner: userId ?? null, work: saved }),
    );
  } catch {
    // Without storage the sign-in still works; the user enters the work again.
  }
}

interface LastWork {
  work: GeneratorWork;
  userId: UserId;
  /** The work is already an editable code of the account. */
  isSaved: boolean;
  isSigningOut: boolean;
  /** The draft in the storage is not read yet, or it waits for its user. */
  isDraftWaiting: boolean;
}

/** Call it when the page or the generator goes away. It keeps the work for the
 * way through the sign-in, and it removes work that must not come back. */
export function leaveWork(storage: DraftStorage, last: LastWork) {
  if (last.isSaved || last.isSigningOut) {
    clearDraft(storage);
    return;
  }
  // The empty work must not replace the draft that waits.
  if (last.isDraftWaiting && last.work === EMPTY_WORK) return;
  saveDraft(storage, last.work, last.userId);
}

export function clearDraft(storage: DraftStorage) {
  try {
    storage.removeItem(AR_DRAFT_KEY);
  } catch {
    // The browser blocks the storage, so there is no draft.
  }
}

/**
 * Reads and removes the draft, so it comes back only one time. Null when there
 * is no draft, or when it is too old or not valid. The work of a signed-in
 * user comes back only for the same user, and it goes away for another user.
 *
 * In two cases the draft stays: "wait" until Clerk answers, and "signed-out"
 * when nobody is signed in now. A session can end while the user works, and
 * then the same user can sign in again. A sign-out removes the draft itself.
 */
export function takeDraft(
  storage: DraftStorage,
  userId: UserId,
  now = Date.now(),
): GeneratorWork | "wait" | "signed-out" | null {
  const draft = readDraft(storage, now);
  if (draft?.owner && !userId) return userId === undefined ? "wait" : "signed-out";
  clearDraft(storage);
  if (!draft || (draft.owner && draft.owner !== userId)) return null;
  const { work } = draft;
  return {
    ...work,
    isEditable: work.isEditable && TRACKABLE_TYPES.has(work.type),
    form: { ...EMPTY_FORM, ...work.form },
  };
}

function readDraft(storage: DraftStorage, now: number) {
  try {
    const draft = draftSchema.parse(JSON.parse(storage.getItem(AR_DRAFT_KEY) ?? ""));
    const age = now - draft.savedAt;
    return age > AR_DRAFT_MAX_AGE_MS || age < -CLOCK_TOLERANCE_MS ? null : draft;
  } catch {
    return null;
  }
}
