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
import { getRowKey, type ListRow, type SameNameChoice } from "./list";

/** What the account of the user has now. */
export interface AccountCodes {
  /** New codes that the limit of the server permits now. Null: no limit. */
  remaining: number | null;
  /** The short link of each editable code, by `ListRow.key`. */
  shortLinks: ReadonlyMap<string, string>;
  /** The links of the codes with the same name, the newest code first. */
  links: ReadonlyMap<string, readonly string[]>;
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
  const links = new Map<string, string[]>();
  for (const { name, destinationUrl, shortUrl } of answer.codes) {
    // The newest code comes first. The oldest one of two equal codes stays, so
    // each try of a list gives the same code.
    const key = getRowKey(name, destinationUrl);
    if (!shortLinks.has(key)) links.set(name, [...(links.get(name) ?? []), destinationUrl]);
    shortLinks.set(key, shortUrl);
  }
  return { remaining: answer.remaining, shortLinks, links };
}

/** True when the row can become an editable code. A text cannot, and a short
 * link of this site would open itself. */
export function canBeEditable({ isLink, content }: ListRow): boolean {
  return isLink && isTrackableAddress(content);
}

/** A row with the name of a code of the account, and another link. A new code
 * would not change the label that the user printed before. */
export interface SameName {
  row: ListRow;
  /** The row with the link of the newest code with this name. */
  present: ListRow;
  /** The codes of the account with this name. */
  count: number;
  choice: SameNameChoice | null;
}

export interface EditableState {
  /** The codes for the files. A row that waits has none. */
  entries: CodeEntry[];
  ready: ListRow[];
  /** Rows that have no code yet. */
  waiting: ListRow[];
  /** Rows that wait for the choice of the user. */
  undecided: ListRow[];
  /** Rows that stay normal codes. */
  normal: ListRow[];
  sameNames: SameName[];
}

export function getEditableState(
  rows: readonly ListRow[],
  { shortLinks, links }: Pick<AccountCodes, "shortLinks" | "links">,
  choices: Readonly<Record<string, SameNameChoice>> = {},
): EditableState {
  const state: EditableState = {
    entries: [],
    ready: [],
    waiting: [],
    undecided: [],
    normal: [],
    sameNames: [],
  };
  const keys = new Set(rows.map(({ key }) => key));
  for (const row of rows) {
    const shortLink = shortLinks.get(row.key);
    if (!canBeEditable(row)) {
      state.normal.push(row);
      state.entries.push({ row, data: row.content, shortLink: null });
    } else if (shortLink) {
      state.ready.push(row);
      state.entries.push({ row, data: shortLink, shortLink });
    } else {
      // A code of another row with the same name is not the one of this row.
      const others = (links.get(row.name) ?? []).filter(
        (link) => row.name && !keys.has(getRowKey(row.name, link)),
      );
      if (others.length === 0) {
        state.waiting.push(row);
        continue;
      }
      const choice = choices[row.key] ?? null;
      const present = { ...row, content: others[0], key: getRowKey(row.name, others[0]) };
      state.sameNames.push({ row, present, count: others.length, choice });
      if (choice === "new") {
        state.waiting.push(row);
      } else if (choice === "present") {
        const presentLink = shortLinks.get(present.key) ?? "";
        state.ready.push(row);
        state.entries.push({ row: present, data: presentLink, shortLink: presentLink });
      } else {
        state.undecided.push(row);
      }
    }
  }
  return state;
}

/**
 * The entries with the short links that the account has now. `lost` has the
 * rows whose code is not there any more: the user deleted it, or changed its
 * link, on another page. Such a code opens nothing or another page, so it must
 * not go into a file.
 */
export function checkEntries(
  entries: readonly CodeEntry[],
  shortLinks: ReadonlyMap<string, string>,
): { entries: CodeEntry[]; lost: ListRow[] } {
  const lost: ListRow[] = [];
  const checked = entries.flatMap((entry) => {
    if (!entry.shortLink) return [entry];
    const shortLink = shortLinks.get(entry.row.key);
    if (shortLink) return [{ ...entry, data: shortLink, shortLink }];
    lost.push(entry.row);
    return [];
  });
  return { entries: checked, lost };
}

/** Two tabs with the same list must not make the same codes. */
const LOCK_NAME = "qr-anvil:bulk-codes";

/** Waits until no other tab makes codes, and then does the work. */
export async function runAlone(work: () => Promise<void>) {
  // Only a secure page has locks, and an old browser has none.
  await (navigator.locks ? navigator.locks.request(LOCK_NAME, work) : work());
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
  const numbers = new Set(selected.map(({ number }) => number));
  const ranges: [first: number, last: number][] = [];
  let isOpen = false;
  for (const { number } of rows) {
    const isSelected = numbers.has(number);
    if (isSelected && isOpen) ranges[ranges.length - 1][1] = number;
    else if (isSelected) ranges.push([number, number]);
    isOpen = isSelected;
  }
  return ranges.map(([first, last]) => (first === last ? `${first}` : `${first}–${last}`));
}
