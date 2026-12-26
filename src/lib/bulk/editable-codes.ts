import { z } from "zod";
import {
  ApiError,
  createEditableCode,
  getVisualPayload,
  type GeneratePayload,
  type Reservation,
} from "@/lib/ar/api";
import { DEFAULT_DESIGN } from "@/lib/ar/draft";
import { isTrackableAddress } from "@/lib/qr";
import type { CodeDesign } from "./draw-code";
import type { CodeEntry } from "./labels";
import { getRowKey, type ListRow } from "./list";

/** What the account of the user has now. */
export interface AccountCodes {
  /** New codes that the limit of the server permits now. Null: no limit. */
  remaining: number | null;
  /** The short link of each editable code, by `ListRow.key`. */
  shortLinks: ReadonlyMap<string, string>;
}

const answerSchema = z.object({
  remaining: z.number().nullable(),
  codes: z.array(
    z.object({ name: z.string(), destinationUrl: z.string(), shortUrl: z.string() }),
  ),
});

export async function loadAccountCodes(): Promise<AccountCodes> {
  let response: Response;
  try {
    response = await fetch("/api/qr/bulk", { cache: "no-store" });
  } catch {
    throw new ApiError(null);
  }
  if (!response.ok) throw new ApiError(response.status);
  const answer = answerSchema.safeParse(await response.json().catch(() => null)).data;
  if (!answer) throw new ApiError(500);
  const shortLinks = new Map<string, string>();
  for (const { name, destinationUrl, shortUrl } of answer.codes) {
    // The newest code comes first. The oldest one of two equal codes stays, so
    // each try of a list gives the same code.
    shortLinks.set(getRowKey(name, destinationUrl), shortUrl);
  }
  return { remaining: answer.remaining, shortLinks };
}

/** True when the row can become an editable code. A text cannot, and a short
 * link of this site would open itself. */
export function canBeEditable({ isLink, content }: ListRow): boolean {
  return isLink && isTrackableAddress(content);
}

export interface EditableState {
  /** The codes for the files. A row that waits has none. */
  entries: CodeEntry[];
  ready: ListRow[];
  /** Rows that have no code yet. */
  waiting: ListRow[];
  /** Rows that stay normal codes. */
  normal: ListRow[];
}

export function getEditableState(
  rows: readonly ListRow[],
  shortLinks: ReadonlyMap<string, string>,
): EditableState {
  const state: EditableState = { entries: [], ready: [], waiting: [], normal: [] };
  for (const row of rows) {
    const shortLink = shortLinks.get(row.key);
    if (!canBeEditable(row)) {
      state.normal.push(row);
      state.entries.push({ row, data: row.content, shortLink: null });
    } else if (shortLink) {
      state.ready.push(row);
      state.entries.push({ row, data: shortLink, shortLink });
    } else {
      state.waiting.push(row);
    }
  }
  return state;
}

/** Why the page stopped before the last row. */
export type StopCause = "offline" | "signed-out" | "busy" | "server";

export interface RunResult {
  stop: StopCause | null;
  /** The keys of the rows that the server did not accept. */
  refused: string[];
}

/** The requests at the same time. */
const LANES = 3;

/**
 * Makes one code after the other. A row that the server refuses does not stop
 * the others. Each other problem stops the run, because the next row would
 * have the same problem.
 */
export async function createCodes(
  rows: readonly ListRow[],
  create: (row: ListRow) => Promise<string>,
  onCreated: (row: ListRow, shortLink: string) => void,
  isCanceled: () => boolean,
): Promise<RunResult> {
  const result: RunResult = { stop: null, refused: [] };
  let next = 0;
  const work = async () => {
    while (next < rows.length && !result.stop && !isCanceled()) {
      const row = rows[next++];
      try {
        onCreated(row, await create(row));
      } catch (error) {
        const status = error instanceof ApiError ? error.status : 500;
        if (status === 400) result.refused.push(row.key);
        else result.stop ??= getStopCause(status);
      }
    }
  };
  await Promise.all(Array.from({ length: LANES }, work));
  return result;
}

function getStopCause(status: number | null): StopCause {
  if (status === null) return "offline";
  if (status === 401) return "signed-out";
  return status === 429 ? "busy" : "server";
}

/**
 * Creates the code of one row. `reservations` keeps the short links that are
 * not yet a code: when the answer of the server is lost, the next try gives
 * the same code and not a second one.
 */
export async function createRowCode(
  row: ListRow,
  design: CodeDesign,
  reservations: Map<string, Reservation>,
): Promise<string> {
  const payload: GeneratePayload & { name?: string } = {
    type: "URL",
    content: row.content,
    ...getVisualPayload(
      {
        ...DEFAULT_DESIGN,
        foreground: design.color,
        errorCorrection: design.logo ? "H" : "M",
      },
      design.logo,
    ),
    isDirect: false,
    name: row.name || undefined,
  };
  const { shortLink } = await createEditableCode(
    payload,
    reservations.get(row.key) ?? null,
    (reservation) => reservations.set(row.key, reservation),
  );
  reservations.delete(row.key);
  return shortLink;
}

/** Row numbers for a person: "1–12, 14". Rows that follow each other in the
 * list are one part, also with an empty row between them. */
export function getRowRanges(
  rows: readonly ListRow[],
  selected: readonly ListRow[],
): string[] {
  const keys = new Set(selected.map(({ key }) => key));
  const ranges: [first: number, last: number][] = [];
  let isOpen = false;
  for (const { key, number } of rows) {
    const isSelected = keys.has(key);
    if (isSelected && isOpen) ranges[ranges.length - 1][1] = number;
    else if (isSelected) ranges.push([number, number]);
    isOpen = isSelected;
  }
  return ranges.map(([first, last]) => (first === last ? `${first}` : `${first}–${last}`));
}
