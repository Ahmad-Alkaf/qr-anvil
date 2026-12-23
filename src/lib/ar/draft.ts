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
import { AR_QR_TYPES, EMPTY_FORM, WIFI_SECURITY_TYPES } from "./form";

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

const workSchema = z.object({
  type: z.enum(AR_QR_TYPES),
  isEditable: z.boolean(),
  form: z.object({
    link: z.string(),
    wifiName: z.string(),
    wifiPassword: z.string(),
    wifiSecurity: z.enum(WIFI_SECURITY_TYPES),
    wifiHidden: z.boolean(),
    phoneCountry: z.string(),
    phone: z.string(),
    message: z.string(),
    text: z.string(),
  }),
  design: designSchema,
  logo: z
    .object({
      name: z.string(),
      // The checked data: URL of the API, so a draft cannot name another image.
      image: qrGenerateSchema.shape.logoUrl.unwrap().unwrap(),
    })
    .nullable(),
});

export type Design = z.infer<typeof designSchema>;
/** All that the user can enter in the generator. */
export type GeneratorWork = z.infer<typeof workSchema>;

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

/**
 * The sign-in leaves the page, so the generator keeps its work in
 * sessionStorage: the browser deletes it when the user closes the tab. The
 * English generator has its own key and format (`lib/generator-draft.ts`).
 */
export const AR_DRAFT_KEY = "qr-anvil:ar-draft";
export const AR_DRAFT_MAX_AGE_MS = 30 * 60 * 1000;
/** The device clock can move back a little during the sign-in. */
const CLOCK_TOLERANCE_MS = 60_000;

const draftSchema = z.object({ savedAt: z.number(), work: workSchema });

type DraftStorage = NonNullable<ReturnType<typeof getSessionStorage>>;

export function saveDraft(storage: DraftStorage, work: GeneratorWork, now = Date.now()) {
  // Nothing to keep. An older draft goes away too: the user removed the work.
  if (JSON.stringify(work) === JSON.stringify(EMPTY_WORK)) {
    clearDraft(storage);
    return;
  }
  try {
    storage.setItem(AR_DRAFT_KEY, JSON.stringify({ savedAt: now, work }));
  } catch {
    // Without storage the sign-in still works; the user enters the work again.
  }
}

export function clearDraft(storage: DraftStorage) {
  try {
    storage.removeItem(AR_DRAFT_KEY);
  } catch {
    // The browser blocks the storage, so there is no draft.
  }
}

/** Null when there is no draft, or when it is too old or not valid. */
export function readDraft(storage: DraftStorage, now = Date.now()): GeneratorWork | null {
  try {
    const draft = draftSchema.parse(JSON.parse(storage.getItem(AR_DRAFT_KEY) ?? ""));
    const age = now - draft.savedAt;
    if (age > AR_DRAFT_MAX_AGE_MS || age < -CLOCK_TOLERANCE_MS) return null;
    const { work } = draft;
    return { ...work, isEditable: work.isEditable && TRACKABLE_TYPES.has(work.type) };
  } catch {
    return null;
  }
}
