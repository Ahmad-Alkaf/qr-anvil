import { useEffect, useState } from "react";
import { PressWatcher } from "@/lib/press-watcher";

/** Tells if the page shows the problem of the fields. */
export function useFieldProblem() {
  const [isShown, setIsShown] = useState(false);
  const [press] = useState(() => new PressWatcher());
  useEffect(() => press.watch(), [press]);

  const set = (next: boolean) => {
    press.cancel();
    setIsShown(next);
  };
  return {
    isShown,
    show: () => set(true),
    hide: () => set(false),
    /** For a field that the user leaves: the text must not move the control that
     * the user presses. `hide` in the click of that control goes first. */
    showAfterPress: () => press.run(() => setIsShown(true)),
  };
}
