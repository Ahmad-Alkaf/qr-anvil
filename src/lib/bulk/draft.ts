import { z } from "zod";
import type { UserId } from "@/lib/ar/draft";
import { parseHexColor } from "@/lib/ar/colors";
import type { getSessionStorage } from "@/lib/generator-draft";
import { qrGenerateSchema } from "@/lib/qr";
import { getSheet } from "./sheet";
import { SEPARATORS } from "./table";

const separatorSchema = z.enum(SEPARATORS);

const choicesSchema = z.object({
  separator: separatorSchema.optional(),
  nameColumn: z.number().int().optional(),
  contentColumn: z.number().int().optional(),
  hasHeading: z.boolean().optional(),
  addHttps: z.boolean().optional(),
  answer: z
    .object({
      separator: separatorSchema,
      contentColumn: z.number().int(),
      cellsAfter: z.union([z.number().int(), z.literal("all")]),
    })
    .optional(),
  texts: z.array(z.string()).optional(),
  sameNames: z.record(z.string(), z.enum(["present", "new"])).optional(),
});

/** More labels in one PDF file need too much memory on a phone. */
export const MAX_COPIES = 50;

const workSchema = z.object({
  text: z.string(),
  choices: choicesSchema,
  isEditable: z.boolean(),
  color: z.string().refine((color) => parseHexColor(color) === color),
  logo: z
    .object({
      name: z.string(),
      // The checked data: URL of the API, so a draft cannot name another image.
      image: qrGenerateSchema.shape.logoUrl.unwrap().unwrap(),
      width: z.number().positive(),
      height: z.number().positive(),
    })
    .nullable(),
  /** Empty until the user chooses one. */
  sheetId: z.string().transform((id) => id && getSheet(id).id),
  hasNames: z.boolean(),
  copies: z.number().int().min(1).max(MAX_COPIES),
  format: z.enum(["png", "svg"]),
});

/** All that the user can enter on the page. */
export type BulkWork = z.infer<typeof workSchema>;

export const EMPTY_WORK: BulkWork = {
  text: "",
  choices: {},
  isEditable: false,
  color: "#000000",
  logo: null,
  sheetId: "",
  hasNames: true,
  copies: 1,
  format: "png",
};

/**
 * The sign-in leaves the page, so the list waits in sessionStorage, as the
 * work of the Arabic generator does (`lib/ar/draft.ts`). The browser deletes
 * it when the user closes the tab. It can wait longer than one code: the user
 * can come back when the limit permits more codes.
 */
export const BULK_DRAFT_KEY = "qr-anvil:bulk-draft";
export const BULK_DRAFT_MAX_AGE_MS = 3 * 60 * 60 * 1000;
/** The device clock can move back a little during the sign-in. */
const CLOCK_TOLERANCE_MS = 60_000;

const draftSchema = z.object({
  savedAt: z.number(),
  /** The signed-in user who made the list, or null. */
  owner: z.string().nullable(),
  work: workSchema,
});

type DraftStorage = NonNullable<ReturnType<typeof getSessionStorage>>;

export function saveBulkDraft(
  storage: DraftStorage,
  work: BulkWork,
  userId: UserId,
  now = Date.now(),
) {
  clearBulkDraft(storage);
  if (!work.text.trim()) return;
  const draft = { savedAt: now, owner: userId ?? null, work };
  try {
    storage.setItem(BULK_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Without storage the sign-in still works; the user gives the list again.
  }
}

export function clearBulkDraft(storage: DraftStorage) {
  try {
    storage.removeItem(BULK_DRAFT_KEY);
  } catch {
    // The browser blocks the storage, so it has no draft.
  }
}

/** What the page knows when it goes away. */
interface LastWork {
  work: BulkWork;
  userId: UserId;
  isSigningOut: boolean;
  /** The draft of a user waits for that user. */
  isDraftWaiting: boolean;
}

/** Saves the work when the page goes away. */
export function leaveBulkWork(
  storage: DraftStorage,
  { work, userId, isSigningOut, isDraftWaiting }: LastWork,
) {
  if (isSigningOut) clearBulkDraft(storage);
  // The empty page must not replace the list that waits for its user.
  else if (!isDraftWaiting || work !== EMPTY_WORK) saveBulkDraft(storage, work, userId);
}

/**
 * Reads and removes the draft. The list of a signed-in user comes back only
 * for that user, so it waits until Clerk answers and while nobody is signed in.
 */
export function takeBulkDraft(
  storage: DraftStorage,
  userId: UserId,
  now = Date.now(),
): BulkWork | "wait" | null {
  const draft = readDraft(storage, now);
  if (draft?.owner && !userId) return "wait";
  clearBulkDraft(storage);
  return !draft || (draft.owner && draft.owner !== userId) ? null : draft.work;
}

function readDraft(storage: DraftStorage, now: number) {
  try {
    const draft = draftSchema.parse(JSON.parse(storage.getItem(BULK_DRAFT_KEY) ?? ""));
    const age = now - draft.savedAt;
    return age > BULK_DRAFT_MAX_AGE_MS || age < -CLOCK_TOLERANCE_MS ? null : draft;
  } catch {
    return null;
  }
}
