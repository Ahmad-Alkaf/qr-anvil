import { useEffect, useSyncExternalStore } from "react";
import type { VisualPayload } from "@/lib/ar/api";
import type { DesignSaver } from "@/lib/ar/design-saver";

const subscribeToNothing = () => () => undefined;

/** Gives each design change to the saver of the created code. */
export function useDesignSaver(saver: DesignSaver | null, visual: VisualPayload) {
  const visualKey = JSON.stringify(visual);

  useEffect(() => {
    saver?.setDesign(JSON.parse(visualKey) as VisualPayload);
  }, [saver, visualKey]);

  // The user leaves the page, or starts another code, before the delay ends.
  useEffect(() => {
    if (!saver) return;
    window.addEventListener("pagehide", saver.leave);
    return () => {
      window.removeEventListener("pagehide", saver.leave);
      saver.leave();
    };
  }, [saver]);

  return useSyncExternalStore(
    saver?.subscribe ?? subscribeToNothing,
    () => saver?.state ?? "saved",
    () => "saved" as const,
  );
}
