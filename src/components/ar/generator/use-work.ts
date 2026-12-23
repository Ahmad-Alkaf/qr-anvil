import { useCallback, useEffect, useRef, useState } from "react";
import {
  clearDraft,
  EMPTY_WORK,
  readDraft,
  saveDraft,
  type GeneratorWork,
} from "@/lib/ar/draft";
import { AR_QR_TYPES } from "@/lib/ar/form";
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
 * comes back when the generator shows again in the same tab.
 *
 * `isSaved` is true when the work is already an editable code of the account,
 * so it must not come back as new work.
 */
export function useWork(isSaved: boolean) {
  const [work, setWork] = useState<GeneratorWork>(EMPTY_WORK);
  const latest = useRef({ work, isSaved });
  const isRestored = useRef(false);

  useEffect(() => {
    latest.current = { work, isSaved };
  });

  // The draft is read after the first frame, so the first render is the same
  // as the HTML of the server.
  useEffect(() => {
    const early = readEarlyInput();
    const frame = window.requestAnimationFrame(() => {
      const storage = getSessionStorage();
      const draft = storage && readDraft(storage);
      isRestored.current = true;
      if (early.link || early.type !== EMPTY_WORK.type) {
        setWork((current) => {
          const { form, ...rest } = draft ?? current;
          return {
            ...rest,
            type: early.type,
            isEditable: rest.isEditable && TRACKABLE_TYPES.has(early.type),
            form: { ...form, link: early.link || form.link },
          };
        });
        return;
      }
      if (!draft) return;
      setWork(draft);
      if (window.location.hash === "#generator") {
        window.requestAnimationFrame(() => {
          document.getElementById("generator")?.scrollIntoView({ block: "start" });
        });
      }
    });

    const save = () => {
      const storage = getSessionStorage();
      // Before the draft is read, the empty work must not replace it.
      if (!storage || !isRestored.current) return;
      if (latest.current.isSaved) clearDraft(storage);
      else saveDraft(storage, latest.current.work);
    };
    window.addEventListener("pagehide", save);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("pagehide", save);
      save();
    };
  }, []);

  const changeWork = useCallback((changes: Partial<GeneratorWork>) => {
    setWork((current) => ({ ...current, ...changes }));
  }, []);

  return [work, changeWork] as const;
}
