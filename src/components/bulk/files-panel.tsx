import { CheckCircle2, FileArchive, Loader2, Printer, TriangleAlert, X } from "lucide-react";
import type { PictureFormat } from "@/lib/bulk/code-files";
import type { BulkText } from "@/lib/bulk/text";
import { cn } from "@/lib/utils";
import { Ranges } from "./editable-panel";
import { primaryButtonClass, secondaryButtonClass } from "./styles";
import type { FileKind, useFiles } from "./use-files";

interface FilesPanelProps {
  text: BulkText;
  files: ReturnType<typeof useFiles>;
  codeCount: number;
  labelCount: number;
  pageCount: number;
  format: PictureFormat;
  /** Why the user cannot download now, or null. */
  problem: Partial<Record<FileKind | "all", string>>;
  isWaiting: boolean;
  onFormatChange: (format: PictureFormat) => void;
  onDownload: (kind: FileKind) => void;
}

export function FilesPanel({
  text,
  files,
  codeCount,
  labelCount,
  pageCount,
  format,
  problem,
  isWaiting,
  onFormatChange,
  onDownload,
}: FilesPanelProps) {
  const t = text.files;
  const { work, result } = files;
  const canDownload = codeCount > 0 && !problem.all;
  const getButtonProps = (kind: FileKind) => ({
    type: "button" as const,
    onClick: () => onDownload(kind),
    // It keeps the focus while the file is made.
    disabled: !canDownload || Boolean(problem[kind]),
    "aria-disabled": work !== null || isWaiting || undefined,
  });
  const getProgress = () =>
    work?.progress ? t.working(work.progress.done, work.progress.total) : t.checking;
  const getIcon = (kind: FileKind, Icon: typeof Printer) =>
    work?.kind === kind ? (
      <Loader2 className="h-5 w-5 shrink-0 animate-spin" aria-hidden="true" />
    ) : (
      <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
    );

  return (
    <div className="space-y-3">
      <button {...getButtonProps("sheet")} className={cn(primaryButtonClass, "w-full flex-col gap-0.5")}>
        <span className="inline-flex items-center gap-2">
          {getIcon("sheet", Printer)}
          {t.sheet}
        </span>
        {canDownload && !problem.sheet && (
          <span className="text-sm font-normal">
            {work?.kind === "sheet" ? getProgress() : t.sheetDetail(labelCount, pageCount)}
          </span>
        )}
      </button>
      <button
        {...getButtonProps("zip")}
        className={cn(secondaryButtonClass, "w-full flex-col gap-0.5 text-base")}
      >
        <span className="inline-flex items-center gap-2">
          {getIcon("zip", FileArchive)}
          {t.zip}
        </span>
        {canDownload && (
          <span className="text-sm font-normal text-gray-300">
            {work?.kind === "zip" ? getProgress() : t.zipDetail(codeCount)}
          </span>
        )}
      </button>

      {work && (
        <button type="button" onClick={files.cancel} className={cn(secondaryButtonClass, "w-full")}>
          <X className="h-4 w-4" aria-hidden="true" />
          {t.cancel}
        </button>
      )}

      <fieldset className="flex items-center justify-center gap-2 text-sm text-gray-300">
        <legend className="sr-only">{t.format}</legend>
        <span aria-hidden="true">{t.format}</span>
        {(["png", "svg"] as const).map((option) => (
          <label key={option} className="flex min-h-11 cursor-pointer items-center gap-1.5 px-1.5">
            <input
              type="radio"
              name="bulk-format"
              value={option}
              checked={format === option}
              onChange={() => onFormatChange(option)}
              className="h-5 w-5 cursor-pointer accent-primary"
            />
            {t.formats[option]}
          </label>
        ))}
      </fieldset>

      <div aria-live="polite" className="space-y-2 text-sm leading-6 text-gray-300">
        {problem.all && <p className="text-center">{problem.all}</p>}
        {problem.sheet && <p className="text-amber-300">{problem.sheet}</p>}
        {result && !result.stop && (
          <p className="flex items-start gap-2">
            <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
            {result.kind === "sheet" ? t.sheetDone : t.zipDone}
          </p>
        )}
        {result?.stop && (
          <div
            className={cn(
              "flex items-start gap-2",
              result.stop.cause === "failed" ? "text-red-400" : "text-amber-300",
            )}
          >
            <TriangleAlert className="mt-1 h-4 w-4 shrink-0" aria-hidden="true" />
            {result.stop.cause === "lost" ? (
              <div>
                <Ranges label={t.lostRows} ranges={result.stop.rows} />
                <p>{t.lostHelp}</p>
              </div>
            ) : (
              <p>{t.stopped[result.stop.cause]}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
