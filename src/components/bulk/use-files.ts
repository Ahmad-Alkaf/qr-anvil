import { useRef, useState } from "react";
import {
  downloadCancelsRequests,
  postInBackground,
  waitAtMost,
} from "@/lib/background-request";
import { makeZip, type PictureFormat } from "@/lib/bulk/code-files";
import type { CodeDesign } from "@/lib/bulk/draw-code";
import type { CodeEntry } from "@/lib/bulk/labels";
import type { SheetOptions } from "@/lib/bulk/sheet-pdf";
import type { BulkText } from "@/lib/bulk/text";
import { downloadBlob } from "@/lib/qr-export";

export type FileKind = "sheet" | "zip";

interface FileWork {
  kind: FileKind;
  done: number;
  total: number;
}

const MAX_WAIT_BEFORE_DOWNLOAD_MS = 4000;

/** Makes the two files, one at a time. */
export function useFiles(text: BulkText) {
  const [work, setWork] = useState<FileWork | null>(null);
  const [result, setResult] = useState<{ kind: FileKind; isDone: boolean } | null>(null);
  const isBusy = useRef(false);
  const countedList = useRef<string | null>(null);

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
    entries: readonly CodeEntry[],
    fileName: string,
    makeFile: (onProgress: (done: number) => void) => Promise<Blob>,
  ) => {
    if (isBusy.current || entries.length === 0) return;
    isBusy.current = true;
    setResult(null);
    setWork({ kind, done: 0, total: entries.length });
    try {
      const file = await makeFile((done) => setWork({ kind, done, total: entries.length }));
      await countList(entries);
      downloadBlob(file, fileName);
      setResult({ kind, isDone: true });
    } catch (error) {
      console.error("The file of the list was not made:", error);
      setResult({ kind, isDone: false });
    }
    isBusy.current = false;
    setWork(null);
  };

  const makeSheet = (
    entries: readonly CodeEntry[],
    design: CodeDesign,
    options: Omit<SheetOptions, "isRtl" | "title">,
  ) =>
    make("sheet", entries, `${text.files.sheetName}-${entries.length}.pdf`, async (onProgress) => {
      const { makeSheetPdf } = await import("@/lib/bulk/sheet-pdf");
      const more = { isRtl: text.isRtl, title: text.sheet.preview };
      return makeSheetPdf(entries, design, { ...options, ...more }, onProgress);
    });

  const makePictures = (
    entries: readonly CodeEntry[],
    design: CodeDesign,
    format: PictureFormat,
  ) =>
    make("zip", entries, `${text.files.zipName}-${entries.length}.zip`, (onProgress) =>
      makeZip(entries, design, format, text.files.headings, onProgress),
    );

  /** Call it when the list or a setting changes: the last file is then old. */
  const forgetResult = () => setResult(null);

  return { work, result, makeSheet, makePictures, forgetResult };
}
