import { FileCode2, FileImage, FileText, Loader2 } from "lucide-react";
import type { DownloadFormat } from "@/lib/qr-export";
import { cn } from "@/lib/utils";

const FORMATS = [
  {
    format: "png",
    name: "PNG",
    use: "للنشر والإرسال",
    icon: FileImage,
    color: "bg-amber-500/15 hover:bg-amber-500/25",
  },
  {
    format: "svg",
    name: "SVG",
    use: "للمصمم والمطبعة",
    icon: FileCode2,
    color: "bg-emerald-500/15 hover:bg-emerald-500/25",
  },
  {
    format: "pdf",
    name: "PDF",
    use: "للطباعة",
    icon: FileText,
    color: "bg-rose-500/15 hover:bg-rose-500/25",
  },
] as const;

interface DownloadsProps {
  /** The format that is in progress. */
  current: DownloadFormat | null;
  /** True while the logo is not ready: a file would not have it. */
  isWaiting: boolean;
  onDownload: (format: DownloadFormat) => void;
}

export function Downloads({ current, isWaiting, onDownload }: DownloadsProps) {
  return (
    <div role="group" aria-labelledby="ar-download-label">
      <p id="ar-download-label" className="mb-2 text-sm font-medium text-gray-200">
        حمّل الباركود
      </p>
      <div className="grid grid-cols-3 gap-2 lg:grid-cols-1">
        {FORMATS.map(({ format, name, use, icon: Icon, color }) => (
          <button
            key={format}
            type="button"
            onClick={() => onDownload(format)}
            aria-disabled={current !== null || isWaiting}
            className={cn(
              "flex flex-col items-center gap-1.5 rounded-xl px-2 py-3.5 text-center transition-colors lg:flex-row lg:gap-3 lg:px-4 lg:py-3 aria-disabled:cursor-wait aria-disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-light",
              color,
            )}
          >
            {current === format ? (
              <Loader2 className="h-5 w-5 animate-spin text-gray-200" aria-hidden="true" />
            ) : (
              <Icon className="h-5 w-5 text-gray-200" aria-hidden="true" />
            )}
            <span className="text-base font-semibold text-white">{name}</span>
            <span className="text-sm leading-5 text-gray-300">{use}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
