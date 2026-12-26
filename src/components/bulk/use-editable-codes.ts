import { useCallback, useEffect, useRef, useState } from "react";
import type { Account } from "@/lib/ar/account";
import type { Reservation } from "@/lib/ar/api";
import type { CodeDesign } from "@/lib/bulk/draw-code";
import {
  createCodes,
  createRowCode,
  getEditableState,
  loadAccountCodes,
  runAlone,
  type AccountCodes,
  type StopCause,
} from "@/lib/bulk/editable-codes";
import type { ListRow, SameNameChoice } from "@/lib/bulk/list";

const REFRESH_MS = 60_000;

const NO_CODES: AccountCodes = { remaining: 0, shortLinks: new Map(), links: new Map() };

/** Everything that belongs to one user. */
interface UserState {
  userId: string;
  codes: AccountCodes | null;
  isFailed: boolean;
  /** The progress while the page makes codes. */
  run: { done: number; total: number } | null;
  stop: StopCause | null;
  /** The keys of the rows that the server did not accept. */
  refused: ReadonlySet<string>;
}

const getNewState = (userId: string): UserState => ({
  userId,
  codes: null,
  isFailed: false,
  run: null,
  stop: null,
  refused: new Set(),
});

/** The editable codes of the list: what the account has, and the work that
 * makes the others. `isActive` is false while the user wants normal codes.
 * `choices` are for the rows with the name of another code. */
export function useEditableCodes(
  { userId }: Account,
  isActive: boolean,
  rows: readonly ListRow[],
  choices?: Readonly<Record<string, SameNameChoice>>,
) {
  const [stored, setStored] = useState<UserState | null>(null);
  const state = userId ? (stored?.userId === userId ? stored : getNewState(userId)) : null;
  const latestUserId = useRef<string | null>(null);
  const reservations = useRef(new Map<string, Reservation>());

  useEffect(() => {
    latestUserId.current = userId ?? null;
    reservations.current = new Map();
    return () => {
      latestUserId.current = null;
    };
  }, [userId]);

  /** Changes the state of this user. A late answer for another user is lost. */
  const change = useCallback((id: string, next: (current: UserState) => Partial<UserState>) => {
    if (latestUserId.current !== id) return;
    setStored((current) => {
      const base = current?.userId === id ? current : getNewState(id);
      return { ...base, ...next(base) };
    });
  }, []);

  /** Gets the codes of the account, or null when the server does not answer. */
  const load = useCallback(async (): Promise<AccountCodes | null> => {
    if (!userId) return null;
    try {
      const codes = await loadAccountCodes();
      change(userId, () => ({ codes, isFailed: false }));
      return codes;
    } catch {
      // The codes that are known stay on the page until the next answer.
      change(userId, () => ({ isFailed: true }));
      return null;
    }
  }, [change, userId]);

  const codes = state?.codes ?? NO_CODES;
  const refused = state?.refused;
  const { waiting, ...editable } = getEditableState(rows, codes, choices);
  const isOpen = ({ key }: ListRow) => !refused?.has(key);
  const open = waiting.filter(isOpen);
  const possible = Math.min(open.length, codes.remaining ?? Infinity);
  const isRunning = Boolean(state?.run);
  const isLimited = Boolean(state?.codes) && possible < open.length;

  useEffect(() => {
    if (isActive) void load();
  }, [isActive, load]);

  // The limit permits more codes after some time.
  useEffect(() => {
    if (!isActive || !isLimited || isRunning) return;
    const refresh = () => {
      if (document.visibilityState === "visible") void load();
    };
    const timer = window.setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [isActive, isLimited, isRunning, load]);

  const create = async (design: CodeDesign) => {
    if (!userId || isRunning) return;
    change(userId, () => ({ run: { done: 0, total: possible }, stop: null }));
    await runAlone(async () => {
      let account: AccountCodes;
      try {
        // Another tab or an earlier try can have made some of them.
        account = await loadAccountCodes();
      } catch {
        change(userId, () => ({ isFailed: true }));
        return;
      }
      const next = getEditableState(rows, account, choices)
        .waiting.filter(isOpen)
        .slice(0, account.remaining ?? undefined);
      change(userId, () => ({
        codes: account,
        isFailed: false,
        run: { done: 0, total: next.length },
      }));
      const result = await createCodes(
        next,
        (row) => createRowCode(row, design, reservations.current),
        (row, shortLink) =>
          change(userId, (current) => ({
            codes: current.codes && {
              ...current.codes,
              remaining: current.codes.remaining && current.codes.remaining - 1,
              shortLinks: new Map(current.codes.shortLinks).set(row.key, shortLink),
            },
            run: current.run && { ...current.run, done: current.run.done + 1 },
          })),
        () => latestUserId.current !== userId,
      );
      change(userId, (current) => ({
        stop: result.stop,
        refused: new Set([...current.refused, ...result.refused]),
      }));
      // The server knows the real number of codes that are left.
      await load();
    });
    change(userId, () => ({ run: null }));
  };

  return {
    ...editable,
    /** Rows that can still become an editable code. */
    open,
    refused: waiting.filter(({ key }) => refused?.has(key)),
    possible,
    run: state?.run ?? null,
    stop: state?.stop ?? null,
    isLoaded: Boolean(state?.codes),
    isFailed: state?.isFailed ?? false,
    load,
    create,
  };
}

export type EditableCodes = ReturnType<typeof useEditableCodes>;
