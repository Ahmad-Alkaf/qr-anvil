import { useCallback, useEffect, useRef, useState } from "react";
import type { Account } from "@/lib/ar/account";
import {
  clearDraft,
  EMPTY_WORK,
  saveDraft,
  takeDraft,
  type GeneratorWork,
} from "@/lib/ar/draft";
import { AR_QR_TYPES } from "@/lib/ar/form";
import { onSignOutElsewhere } from "@/lib/ar/sign-out-signal";
import { getSessionStorage } from "@/lib/generator-draft";
import { TRACKABLE_TYPES } from "@/lib/qr";

/**
 * What the user entered before the scripts of the page ran. The page shows the
 * form at once, and React does not report the changes of that time. Call it
 * before the first change of the state, which writes over the fields.
 */
function readEarlyInput(): Pick<GeneratorWork, "type"> & { link: string } {
  const link = document.querySelector<HTMLInputElement>("#ar-link");
  const typeTile = document.querySelector<HTMLInputElement>('[name="ar-type"]:checked');
  return {
    link: link?.value ?? "",
    type: AR_QR_TYPES.find((type) => type === typeTile?.value) ?? EMPTY_WORK.type,
  };
}

/**
 * The work of the user, kept for the way through the sign-in: it is saved
 * when the page goes away (the sign-in, a reload, or another page), and it
 * comes back when the same user shows the generator again in the same tab.
 *
 * `isSaved` is true when the work is already an editable code of the account,
 * so it must not come back as new work.
 *
 * `hasHiddenWork` is true when the work of a signed-in user waits for that
 * user, and nobody is signed in now.
 */
export function useWork({ userId, isSigningOut }: Account, isSaved: boolean) {
  const [work, setWork] = useState<GeneratorWork>(EMPTY_WORK);
  const [isDraftHidden, setIsDraftHidden] = useState(false);
  const mustForget = isSaved || isSigningOut;
  const latest = useRef({ work, userId, mustForget });
  const isRestored = useRef(false);

  useEffect(() => {
    latest.current = { work, userId, mustForget };
  });

  // The draft is read after the first frame, so the first render is the same
  // as the HTML of the server. The draft of a signed-in user waits for Clerk.
  useEffect(() => {
    if (isRestored.current) return;
    const early = readEarlyInput();
    const frame = window.requestAnimationFrame(() => {
      const storage = getSessionStorage();
      const draft = storage && takeDraft(storage, userId);
      const isWaiting = draft === "wait" || draft === "signed-out";
      isRestored.current = !isWaiting;
      setIsDraftHidden(draft === "signed-out");
      // The user entered new work while the draft had to wait.
      if (latest.current.work !== EMPTY_WORK) return;
      const saved = isWaiting ? null : draft;
      if (early.link || early.type !== EMPTY_WORK.type) {
        setWork((current) => {
          const { form, ...rest } = saved ?? current;
          return {
            ...rest,
            type: early.type,
            isEditable: rest.isEditable && TRACKABLE_TYPES.has(early.type),
            form: { ...form, link: early.link || form.link },
          };
        });
        return;
      }
      if (!saved) return;
      setWork(saved);
      if (window.location.hash === "#generator") {
        window.requestAnimationFrame(() => {
          document.getElementById("generator")?.scrollIntoView({ block: "start" });
        });
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [userId]);

  useEffect(() => {
    const save = () => {
      const storage = getSessionStorage();
      if (!storage) return;
      const { work: lastWork, userId: owner, mustForget: isForgotten } = latest.current;
      if (isForgotten) {
        clearDraft(storage);
        return;
      }
      // Before the draft is read, the empty work must not replace it.
      if (!isRestored.current && lastWork === EMPTY_WORK) return;
      saveDraft(storage, lastWork, owner);
    };
    window.addEventListener("pagehide", save);
    return () => {
      window.removeEventListener("pagehide", save);
      save();
    };
  }, []);

  // The header removes the draft. Here the work on the screen goes away too,
  // so that it is not saved again. Clerk can tell this tab before or after.
  useEffect(
    () =>
      onSignOutElsewhere(() => {
        isRestored.current = true;
        setIsDraftHidden(false);
        if (!latest.current.userId) return;
        latest.current.work = EMPTY_WORK;
        setWork(EMPTY_WORK);
      }),
    [],
  );

  /** Give a function, so a change that ends later (a logo) keeps the changes
   * that the user made in that time. */
  const changeWork = useCallback((change: (current: GeneratorWork) => GeneratorWork) => {
    setWork(change);
  }, []);

  const hasHiddenWork = isDraftHidden && work === EMPTY_WORK;
  return { work, changeWork, hasHiddenWork };
}
