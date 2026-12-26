import { useEffect, useRef, useState } from "react";
import { isLoadError } from "@/lib/ar/messages";
import {
  downloadCancelsRequests,
  postInBackground,
  waitAtMost,
} from "@/lib/background-request";
import { makeZip, type FileStop, type OnProgress, type PictureFormat } from "@/lib/bulk/code-files";
import type { CodeDesign } from "@/lib/bulk/draw-code";
import type { CodeEntry } from "@/lib/bulk/labels";
import type { SheetOptions } from "@/lib/bulk/sheet-pdf";
import type { BulkText } from "@/lib/bulk/text";
import { downloadBlob } from "@/lib/qr-export";

export type FileKind = "sheet" | "zip";

interface FileWork {
  kind: FileKind;
  /** Null while the page checks the codes. */
  progress: { done: number; total: number } | null;
}

interface FileResult {
  kind: FileKind;
  /** Null when the file is made. */
  stop: FileStop | null;
}

/** The codes for the file, or why there is no file. */
export type CheckedEntries = { entries: readonly CodeEntry[] } | { stop: FileStop };

const MAX_WAIT_BEFORE_DOWNLOAD_MS = 4000;

type MakeFile = (
  entries: readonly CodeEntry[],
  onProgress: OnProgress,
  signal: AbortSignal,
) => Promise<{ file: Blob; name: string }>;

/** Makes the two files, one at a time. */
export function useFiles(text: BulkText) {
  const [work, setWork] = useState<FileWork | null>(null);
  const [result, setResult] = useState<FileResult | null>(null);
  const controller = useRef<AbortController | null>(null);
  const countedList = useRef<string | null>(null);

  // No download starts on the next page.
  useEffect(() => () => controller.current?.abort("canceled"), []);

  /** Counts one code for a list that the user downloads: only its type, never
   * the content. The other file of the same list does not count again. */
  const countList = async (entries: readonly CodeEntry[]) => {
    const list = JSON.stringify(entries.map(({ data }) => data));
    if (countedList.current === list) return;
    countedList.current = list;
    const type = entries[0].row.isLink ? "URL" : "PLAIN_TEXT";
    const request = postInBackground("/api/qr/track", JSON.stringify({ type }));
    if (!request.keepalive && downloadCancelsRequests()) {
      await waitAtMost(request.done, MAX_WAIT_BEFORE_DOWNLOAD_MS);
    }
  };

  const make = async (
    kind: FileKind,
    getEntries: () => Promise<CheckedEntries>,
    makeFile: MakeFile,
  ) => {
    if (controller.current) return;
    const { signal } = (controller.current = new AbortController());
    setResult(null);
    setWork({ kind, progress: null });
    let stop: FileStop | null = null;
    try {
      const checked = await getEntries();
      signal.throwIfAborted();
      if ("stop" in checked) {
        stop = checked.stop;
      } else {
        const { entries } = checked;
        const showProgress = (done: number) =>
          setWork({ kind, progress: { done, total: entries.length } });
        showProgress(0);
        const { file, name } = await makeFile(entries, showProgress, signal);
        signal.throwIfAborted();
        await countList(entries);
        signal.throwIfAborted();
        downloadBlob(file, name);
      }
    } catch (error) {
      if (signal.aborted) {
        stop = { cause: signal.reason === "changed" ? "changed" : "canceled" };
      } else {
        console.error("The file of the list was not made:", error);
        stop = { cause: isLoadError(error) ? "offline" : "failed" };
      }
    }
    controller.current = null;
    setWork(null);
    setResult({ kind, stop });
  };

  const makeSheet = (
    getEntries: () => Promise<CheckedEntries>,
    design: CodeDesign,
    options: Omit<SheetOptions, "isRtl" | "title">,
  ) =>
    make("sheet", getEntries, async (entries, onProgress, signal) => {
      const { makeSheetPdf } = await import("@/lib/bulk/sheet-pdf");
      const more = { isRtl: text.isRtl, title: text.sheet.preview };
      return {
        file: await makeSheetPdf(entries, design, { ...options, ...more }, onProgress, signal),
        name: `${text.files.sheetName}-${entries.length}.pdf`,
      };
    });

  const makePictures = (
    getEntries: () => Promise<CheckedEntries>,
    design: CodeDesign,
    format: PictureFormat,
  ) =>
    make("zip", getEntries, async (entries, onProgress, signal) => ({
      file: await makeZip(entries, design, format, text.files.headings, onProgress, signal),
      name: `${text.files.zipName}-${entries.length}.zip`,
    }));

  /** Call it when the list or a setting changes: the last file is then old, and
   * a file that the page makes now would be old too. */
  const forget = () => {
    if (controller.current) controller.current.abort("changed");
    else setResult(null);
  };

  const cancel = () => controller.current?.abort("canceled");

  return { work, result, makeSheet, makePictures, forget, cancel };
}
