import { getChangedFields, saveDesign, type VisualPayload } from "./api";

const SAVE_DELAY_MS = 800;
/** Browsers refuse a keepalive request with a larger body. */
const MAX_KEEPALIVE_LENGTH = 48 * 1024;

export type DesignSaveState = "saved" | "saving" | "error";

/**
 * Saves each design change of one created editable code, so that the list
 * later shows and downloads the same design. A change waits a short time for
 * the next one; `flush` and `leave` send it at once.
 */
export class DesignSaver {
  state: DesignSaveState = "saved";
  private design: VisualPayload;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private queue: Promise<void> = Promise.resolve();
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly id: string,
    design: VisualPayload,
    /** The design that the server has, or null when it is not known. */
    private stored: VisualPayload | null,
  ) {
    this.design = design;
  }

  setDesign(design: VisualPayload) {
    this.design = design;
    clearTimeout(this.timer);
    if (this.hasChanges()) this.timer = setTimeout(this.flush, SAVE_DELAY_MS);
  }

  hasChanges(): boolean {
    return Object.keys(this.getChanges()).length > 0;
  }

  /** Ends when the server has the present design, or when the save failed. */
  flush = (): Promise<void> => {
    clearTimeout(this.timer);
    // One request at a time: the last design must also be the last one that
    // the server gets.
    this.queue = this.queue.then(() => this.send());
    return this.queue;
  };

  /** Call it when the page or the generator goes away: it does not wait. */
  leave = () => {
    clearTimeout(this.timer);
    const changes = this.getChanges();
    if (Object.keys(changes).length === 0) return;
    this.stored = this.design;
    const keepalive = JSON.stringify(changes).length <= MAX_KEEPALIVE_LENGTH;
    saveDesign(this.id, changes, { keepalive }).catch(() => undefined);
  };

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private getChanges() {
    return getChangedFields(this.stored, this.design);
  }

  private async send() {
    const { design } = this;
    const changes = this.getChanges();
    if (Object.keys(changes).length > 0) {
      this.setState("saving");
      try {
        await saveDesign(this.id, changes);
        this.stored = design;
      } catch {
        this.setState("error");
        return;
      }
    }
    this.setState("saved");
  }

  private setState(state: DesignSaveState) {
    this.state = state;
    for (const listener of this.listeners) listener();
  }
}
