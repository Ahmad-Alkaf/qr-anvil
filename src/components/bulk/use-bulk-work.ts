import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { getNextVisit, type Account } from "@/lib/ar/account";
import { onSignOutElsewhere } from "@/lib/ar/sign-out-signal";
import {
  clearBulkDraft,
  EMPTY_WORK,
  leaveBulkWork,
  takeBulkDraft,
  type BulkWork,
} from "@/lib/bulk/draft";
import { getSessionStorage } from "@/lib/generator-draft";

/** The place where the user goes on after the sign-in. */
export const MODE_ID = "tracked-codes";

/**
 * The list and the settings of the user. They wait in the browser when the
 * page goes away (the sign-in, a reload, or another page), and they come back
 * in the same tab. When the user signs out, also in another tab, the list
 * leaves the page. `onGone` stops the work that still has the list.
 */
export function useBulkWork(
  { userId, isSigningOut }: Account,
  listRef: RefObject<HTMLTextAreaElement | null>,
  onGone: () => void,
) {
  const [work, setWork] = useState<BulkWork>(EMPTY_WORK);
  /** The user comes back from the sign-in, and goes on at the second step. */
  const [isBack, setIsBack] = useState(false);
  /** It has another number when the user left the page. */
  const [visit, setVisit] = useState({ userId, number: 0 });
  const latest = useRef({ work, userId, isSigningOut, onGone });
  const isRestored = useRef(false);

  // Clerk tells also of a sign-out in another tab. It gives the same answer
  // for a session that ended, so the page tells why the list is not there.
  const next = getNextVisit(visit, userId);
  if (next !== visit) {
    setVisit(next);
    if (next.number !== visit.number) setWork(EMPTY_WORK);
  }

  useEffect(() => {
    latest.current = { work, userId, isSigningOut, onGone };
  });

  useEffect(() => {
    if (visit.number === 0) return;
    const storage = getSessionStorage();
    if (storage) clearBulkDraft(storage);
    isRestored.current = true;
    latest.current.onGone();
  }, [visit.number]);

  // An Arabic page tells the other tabs at once, before the answer of Clerk.
  useEffect(
    () =>
      onSignOutElsewhere(() => {
        const storage = getSessionStorage();
        if (storage) clearBulkDraft(storage);
        if (!latest.current.userId) return;
        setWork(EMPTY_WORK);
        setVisit((current) => ({ ...current, number: current.number + 1 }));
      }),
    [],
  );

  // After the first frame, so the first render is the same as the HTML of the
  // server. The list of a signed-in user waits for Clerk.
  useEffect(() => {
    if (isRestored.current) return;
    // The user can type before the scripts run, and React does not report it.
    const early = listRef.current?.value ?? "";
    const frame = window.requestAnimationFrame(() => {
      const storage = getSessionStorage();
      const draft = storage && takeBulkDraft(storage, userId);
      isRestored.current = draft !== "wait";
      if (latest.current.work !== EMPTY_WORK) return;
      if (early) {
        setWork((current) => ({ ...current, text: early }));
      } else if (draft && draft !== "wait") {
        setWork(draft);
        setIsBack(window.location.hash === `#${MODE_ID}`);
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [userId, listRef]);

  useEffect(() => {
    const save = () => {
      const storage = getSessionStorage();
      if (!storage) return;
      leaveBulkWork(storage, { ...latest.current, isDraftWaiting: !isRestored.current });
    };
    window.addEventListener("pagehide", save);
    return () => {
      window.removeEventListener("pagehide", save);
      save();
    };
  }, []);

  const change = useCallback((changes: Partial<BulkWork>) => {
    setWork((current) => ({ ...current, ...changes }));
  }, []);

  /** The page is empty because its user left. */
  const isRemoved = visit.number > 0 && work === EMPTY_WORK;
  return { work, change, isBack, visitNumber: visit.number, isRemoved };
}
