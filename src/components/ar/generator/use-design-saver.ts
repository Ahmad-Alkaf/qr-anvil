import { useCallback, useEffect, useRef, useState } from "react";
import { getChangedFields, saveDesign, type getVisualPayload } from "@/lib/ar/api";

type VisualPayload = ReturnType<typeof getVisualPayload>;

const SAVE_DELAY_MS = 800;
/** Browsers refuse a keepalive request with a larger body. */
const MAX_KEEPALIVE_LENGTH = 48 * 1024;

export type DesignSaveState = "saved" | "saving" | "error";

interface SavedCode {
  id: string;
  /** The design that the server has. */
  visual: VisualPayload;
}

/** Saves each design change of a created editable code, so that the list
 * later shows and downloads the same design. */
export function useDesignSaver(code: SavedCode | null, visual: VisualPayload) {
  const [state, setState] = useState<DesignSaveState>("saved");
  const saved = useRef<SavedCode | null>(null);
  const latest = useRef(visual);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const visualKey = JSON.stringify(visual);

  useEffect(() => {
    latest.current = visual;
    if (saved.current?.id !== code?.id) saved.current = code;
  });

  // One request at a time: the last design must also be the last one that the
  // server gets.
  const save = useCallback(() => {
    queue.current = queue.current.then(async () => {
      const target = saved.current;
      if (!target) return;
      const next = latest.current;
      const changes = getChangedFields(target.visual, next);
      if (Object.keys(changes).length === 0) {
        setState("saved");
        return;
      }
      setState("saving");
      try {
        await saveDesign(target.id, changes);
        target.visual = next;
        setState("saved");
      } catch {
        setState("error");
      }
    });
  }, []);

  useEffect(() => {
    if (!code) return;
    const timer = window.setTimeout(save, SAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [code, visualKey, save]);

  // The user leaves before the delay ends.
  useEffect(() => {
    const saveNow = () => {
      const target = saved.current;
      if (!target) return;
      const changes = getChangedFields(target.visual, latest.current);
      const { length } = JSON.stringify(changes);
      if (Object.keys(changes).length === 0) return;
      target.visual = latest.current;
      saveDesign(target.id, changes, { keepalive: length <= MAX_KEEPALIVE_LENGTH }).catch(
        () => undefined,
      );
    };
    window.addEventListener("pagehide", saveNow);
    return () => {
      window.removeEventListener("pagehide", saveNow);
      saveNow();
    };
  }, []);

  return { state, retry: save };
}
