import { useEffect, useRef, useState } from "react";
import { createCodeRecorder, getBackground, type GeneratePayload } from "@/lib/ar/api";
import type { Design, Logo } from "@/lib/ar/draft";
import type { ArQRType } from "@/lib/ar/form";
import { describeRenderError } from "@/lib/ar/messages";
import { waitAtMost } from "@/lib/background-request";
import { downloadBlob, renderQRBlob, type DownloadFormat } from "@/lib/qr-export";
import { sharePicture } from "@/lib/share-picture";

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

/** Gives null when the code is not ready. */
type GetCode = () => CurrentCode | null;

interface CodeFilesOptions {
  type: ArQRType;
  design: Design;
  logo: Logo | null;
  isSignedIn: boolean;
  /** Gets null at the start of each file. */
  onError: (text: string | null) => void;
}

/** The share sheet needs a moment to open, and a second tap in that time must
 * do nothing. After it the buttons work, also when the sheet never answers. */
const SHEET_OPENS_MS = 1000;

/** The files of the code on the screen: the downloads, and the picture for the
 * share sheet of a phone. */
export function useCodeFiles({ type, design, logo, isSignedIn, onError }: CodeFilesOptions) {
  const [current, setCurrent] = useState<FileTarget | null>(null);
  const [last, setLast] = useState<LastFile | null>(null);
  const [recordCode] = useState(createCodeRecorder);
  /** Changes with each file and with each change of the code. */
  const visit = useRef(0);
  const isGone = useRef(false);

  useEffect(() => {
    isGone.current = false;
    return () => {
      isGone.current = true;
    };
  }, []);

  /** Removes the line about the last file. */
  const clear = () => {
    visit.current++;
    setLast(null);
  };

  const start = (target: FileTarget, getCode: GetCode) => {
    if (current) return null;
    const code = getCode();
    if (!code) return null;
    clear();
    setCurrent(target);
    onError(null);
    return { ...code, visit: visit.current };
  };
  type StartedFile = NonNullable<ReturnType<typeof start>>;

  const isOnScreen = (file: StartedFile) => !isGone.current && file.visit === visit.current;

  const show = (
    target: FileTarget,
    file: StartedFile,
    isSaved?: Promise<boolean | undefined>,
  ) => {
    if (!isOnScreen(file)) return;
    setLast({ target, copy: "none" });
    void isSaved?.then((saved) => {
      if (saved === undefined || !isOnScreen(file)) return;
      setLast({ target, copy: saved ? "saved" : "failed" });
    });
  };

  const draw = (data: string, format: DownloadFormat, bgColor = getBackground(design)) =>
    renderQRBlob({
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
      isVectorPdf: true,
    });
  const showError = (error: unknown) =>
    onError(
      describeRenderError(error, {
        hasLogo: !!logo,
        level: design.errorCorrection,
        editable: true,
      }),
    );
  const getName = (format: DownloadFormat) => `qr-anvil-${type.toLowerCase()}.${format}`;

  const save = async (format: DownloadFormat, file: StartedFile) => {
    try {
      const blob = await draw(file.data, format);
      const record = file.payload && (await recordCode(file.payload, isSignedIn));
      downloadBlob(blob, getName(format));
      show(format, file, record?.isSaved);
    } catch (error) {
      showError(error);
    } finally {
      setCurrent(null);
    }
  };

  const download = async (format: DownloadFormat, getCode: GetCode) => {
    const file = start(format, getCode);
    if (file) await save(format, file);
  };

  const share = async (getCode: GetCode) => {
    const file = start("share", getCode);
    if (!file) return;
    let picture: Blob;
    try {
      // Chat apps can show a transparent picture on black.
      picture = await draw(file.data, "png", design.isTransparent ? "#ffffff" : undefined);
    } catch (error) {
      showError(error);
      setCurrent(null);
      return;
    }
    const sharing = sharePicture(picture, getName("png"));
    await waitAtMost(sharing, SHEET_OPENS_MS);
    setCurrent(null);

    const result = await sharing;
    if (result === "shared") {
      // The user can sign out before the sheet answers.
      const isSaved =
        file.payload &&
        recordCode(file.payload, isSignedIn && !isGone.current).then(
          (record) => record.isSaved,
        );
      show("share", file, isSaved ?? undefined);
    } else if (result === "failed" && isOnScreen(file)) {
      setCurrent("png");
      await save("png", file);
    }
  };

  return { current, last, clear, download, share };
}
