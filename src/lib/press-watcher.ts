/** Before the handlers of the page. */
const CAPTURE = { capture: true };

/**
 * A press on a control first takes the focus from the field that has it. A text
 * that comes at that moment moves the control away from the pointer, and the
 * click then misses it. So an action of the field that the user leaves waits
 * for the end of the press. Without a press, for example with the Tab key, it
 * does not wait.
 *
 * A tap is the same: the browser sends its mouse events after the touch.
 */
export class PressWatcher {
  /** True in the task of a mousedown: the focus changes in the same task. */
  private isStarting = false;
  private stopWaiting = () => {};

  /** Returns the function that stops it. */
  watch = () => {
    document.addEventListener("mousedown", this.start, CAPTURE);
    return () => {
      document.removeEventListener("mousedown", this.start, CAPTURE);
      this.cancel();
    };
  };

  /** Runs the action now, or directly after the click of the press. */
  run(action: () => void) {
    this.cancel();
    if (!this.isStarting) {
      action();
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const end = (event: Event) => {
      // After a drag, a menu, or a release outside the page there is no
      // mouseup. Then the next move without a button is the end.
      if (event.type === "mousemove" && (event as MouseEvent).buttons !== 0) return;
      // The click comes in the task of the mouseup.
      timer ??= setTimeout(() => {
        this.cancel();
        action();
      });
    };
    const events = ["mouseup", "mousemove", "keydown"];
    for (const name of events) document.addEventListener(name, end, CAPTURE);
    this.stopWaiting = () => {
      clearTimeout(timer);
      for (const name of events) document.removeEventListener(name, end, CAPTURE);
    };
  }

  /** Forgets an action that still waits. */
  cancel() {
    this.stopWaiting();
    this.stopWaiting = () => {};
  }

  private start = () => {
    this.isStarting = true;
    setTimeout(() => {
      this.isStarting = false;
    });
  };
}
