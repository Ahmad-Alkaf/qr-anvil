import { waitAtMost } from "@/lib/background-request";
import { downloadBlob, renderQRBlob, type DownloadFormat } from "@/lib/qr-export";
import { sharePicture } from "@/lib/share-picture";
import { createCodeRecorder, getBackground, type GeneratePayload } from "./api";
import type { Design, Logo } from "./draft";
import type { ArQRType } from "./form";
import { describeRenderError } from "./messages";

/** A file of the code, or its picture in another app. */
export type FileTarget = DownloadFormat | "share";

export interface LastFile {
  target: FileTarget;
  /** The copy of a normal code in the list of a signed-in user. */
  copy: "none" | "saved" | "failed";
}

/** The code on the screen. */
export interface CurrentCode {
  /** The text in the code. */
  data: string;
  /** Null for an editable code: it was counted and saved at its creation. */
  payload: GeneratePayload | null;
}

/** All that a file needs, as it was at the tap. */
export interface FileSource extends CurrentCode {
  type: ArQRType;
  design: Design;
  logo: Logo | null;
  isSignedIn: boolean;
}

/** Gives null when the code is not ready. */
type GetSource = () => FileSource | null;

interface StartedFile extends FileSource {
  visit: number;
}

export interface CodeFilesState {
  /** The file that is in progress. */
  current: FileTarget | null;
  last: LastFile | null;
}

/** The share sheet needs a moment to open, and a second tap in that time must
 * do nothing. After it the buttons work, also when the sheet never answers. */
const SHEET_OPENS_MS = 1000;

/** The files of the code on the screen: the downloads, and the picture for the
 * share sheet of a phone. */
export class CodeFiles {
  state: CodeFilesState = { current: null, last: null };
  private readonly record = createCodeRecorder();
  private readonly listeners = new Set<() => void>();
  /** Changes with each file and with each change of the code. */
  private visit = 0;
  private isGone = false;

  /** `onError` gets null at the start of each file. */
  constructor(private readonly onError: (text: string | null) => void) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Call it when the generator shows, and the function that it returns when
   * the generator goes away. */
  enter = () => {
    this.isGone = false;
    return () => {
      this.isGone = true;
    };
  };

  /** Removes the line about the last file. */
  clear = () => {
    this.visit++;
    if (this.state.last) this.change({ last: null });
  };

  download = async (format: DownloadFormat, getSource: GetSource) => {
    const file = this.start(format, getSource);
    if (file) await this.save(format, file);
  };

  share = async (getSource: GetSource) => {
    const file = this.start("share", getSource);
    if (!file) return;
    let picture: Blob;
    try {
      // Chat apps can show a transparent picture on black.
      const background = file.design.isTransparent ? "#ffffff" : file.design.background;
      picture = await draw(file, "png", background);
    } catch (error) {
      this.showError(error, file);
      this.change({ current: null });
      return;
    }
    const sharing = sharePicture(picture, getName(file, "png"));
    await waitAtMost(sharing, SHEET_OPENS_MS);
    this.change({ current: null });

    const result = await sharing;
    if (result === "shared") {
      // The user can sign out before the sheet answers.
      const isSaved =
        file.payload &&
        this.record(file.payload, file.isSignedIn && !this.isGone).then(
          (record) => record.isSaved,
        );
      this.show("share", file, isSaved ?? undefined);
    } else if (result === "failed" && this.isOnScreen(file)) {
      this.change({ current: "png" });
      await this.save("png", file);
    }
  };

  private start(target: FileTarget, getSource: GetSource): StartedFile | null {
    if (this.state.current) return null;
    const source = getSource();
    if (!source) return null;
    this.clear();
    this.change({ current: target });
    this.onError(null);
    return { ...source, visit: this.visit };
  }

  private async save(format: DownloadFormat, file: StartedFile) {
    try {
      const blob = await draw(file, format, getBackground(file.design));
      const record = file.payload && (await this.record(file.payload, file.isSignedIn));
      downloadBlob(blob, getName(file, format));
      this.show(format, file, record?.isSaved);
    } catch (error) {
      this.showError(error, file);
    } finally {
      this.change({ current: null });
    }
  }

  private isOnScreen(file: StartedFile) {
    return !this.isGone && file.visit === this.visit;
  }

  private show(
    target: FileTarget,
    file: StartedFile,
    isSaved?: Promise<boolean | undefined>,
  ) {
    if (!this.isOnScreen(file)) return;
    this.change({ last: { target, copy: "none" } });
    void isSaved?.then((saved) => {
      if (saved === undefined || !this.isOnScreen(file)) return;
      this.change({ last: { target, copy: saved ? "saved" : "failed" } });
    });
  }

  private showError(error: unknown, { design, logo }: StartedFile) {
    const context = { hasLogo: !!logo, level: design.errorCorrection, editable: true };
    this.onError(describeRenderError(error, context));
  }

  private change(changes: Partial<CodeFilesState>) {
    this.state = { ...this.state, ...changes };
    this.listeners.forEach((listener) => listener());
  }
}

function draw({ data, design, logo }: FileSource, format: DownloadFormat, bgColor: string) {
  return renderQRBlob({
    data,
    format,
    fgColor: design.foreground,
    bgColor,
    errorCorrection: design.errorCorrection,
    dotType: design.dotType,
    cornerSquareType: design.cornerSquareType,
    cornerDotType: design.cornerDotType,
    logoImage: logo?.image,
    logoSize: design.logoSize,
    logoMargin: design.logoMargin,
    logoOverscan: design.logoOverscan,
  });
}

function getName({ type }: FileSource, format: DownloadFormat) {
  return `qr-anvil-${type.toLowerCase()}.${format}`;
}
