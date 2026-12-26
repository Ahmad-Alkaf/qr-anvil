import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { Account } from "@/lib/ar/account";
import {
  clearBulkDraft,
  EMPTY_WORK,
  saveBulkDraft,
  takeBulkDraft,
  type BulkWork,
} from "@/lib/bulk/draft";
import { getSessionStorage } from "@/lib/generator-draft";

/** The place where the user goes on after the sign-in. */
export const MODE_ID = "tracked-codes";

/**
 * The list and the settings of the user. They wait in the browser when the
 * page goes away (the sign-in, a reload, or another page), and they come back
 * in the same tab.
 */
export function useBulkWork(
  { userId, isSigningOut }: Account,
  listRef: RefObject<HTMLTextAreaElement | null>,
) {
  const [work, setWork] = useState<BulkWork>(EMPTY_WORK);
  /** The user comes back from the sign-in, and goes on at the second step. */
  const [isBack, setIsBack] = useState(false);
  const latest = useRef({ work, userId, isSigningOut });
  const isRestored = useRef(false);

  useEffect(() => {
    latest.current = { work, userId, isSigningOut };
  });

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
      const last = latest.current;
      if (last.isSigningOut) clearBulkDraft(storage);
      // The empty page must not replace the list that waits for its user.
      else if (isRestored.current || last.work !== EMPTY_WORK) {
        saveBulkDraft(storage, last.work, last.userId);
      }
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

  return { work, change, isBack };
}
