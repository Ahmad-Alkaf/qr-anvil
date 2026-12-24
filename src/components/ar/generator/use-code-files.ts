import { useEffect, useState, useSyncExternalStore } from "react";
import { CodeFiles, type CurrentCode, type FileSource } from "@/lib/ar/code-files";
import type { DownloadFormat } from "@/lib/qr-export";

/** Gives null when the code is not ready. */
type GetCode = () => CurrentCode | null;

interface CodeFilesOptions extends Omit<FileSource, keyof CurrentCode> {
  /** Gets null at the start of each file. The one of the first render stays. */
  onError: (text: string | null) => void;
}

/** The files of the code on the screen, with the design that it has now. */
export function useCodeFiles({ onError, ...present }: CodeFilesOptions) {
  const [files] = useState(() => new CodeFiles(onError));
  const { current, last } = useSyncExternalStore(
    files.subscribe,
    () => files.state,
    () => files.state,
  );
  useEffect(() => files.enter(), [files]);

  const getSource = (getCode: GetCode) => () => {
    const code = getCode();
    return code && { ...present, ...code };
  };
  return {
    current,
    last,
    clear: files.clear,
    download: (format: DownloadFormat, getCode: GetCode) =>
      files.download(format, getSource(getCode)),
    share: (getCode: GetCode) => files.share(getSource(getCode)),
  };
}
