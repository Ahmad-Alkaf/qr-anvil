import { CheckCircle2, FileCode2, FileImage, FileText, Loader2, Share2 } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import type { FileTarget, LastFile } from "@/lib/ar/code-files";
import { AR_CODES_PATH } from "@/lib/ar/paths";
import type { DownloadFormat } from "@/lib/qr-export";
import { canSharePicture, isMobileSafari } from "@/lib/share-picture";
import { cn } from "@/lib/utils";
import { linkClass, primaryButtonClass } from "../styles";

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
  /** The file that is in progress. */
  current: FileTarget | null;
  /** True while the logo is not ready: a file would not have it. */
  isWaiting: boolean;
  onDownload: (format: DownloadFormat) => void;
  onShare: () => void;
}

const subscribeToNothing = () => () => {};

export function Downloads({ current, isWaiting, onDownload, onShare }: DownloadsProps) {
  // The HTML of the server does not have the share button.
  const canShare = useSyncExternalStore(subscribeToNothing, canSharePicture, () => false);
  const isBusy = current !== null || isWaiting;
  return (
    <>
      {canShare && (
        <div>
          <button
            type="button"
            onClick={onShare}
            aria-disabled={isBusy}
            aria-describedby="ar-share-help"
            className={cn(
              primaryButtonClass,
              "w-full aria-disabled:cursor-wait aria-disabled:opacity-60",
            )}
          >
            {current === "share" ? (
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            ) : (
              <Share2 className="h-5 w-5" aria-hidden="true" />
            )}
            أرسل صورة الباركود
          </button>
          <p id="ar-share-help" className="mt-2 text-center text-sm leading-6 text-gray-400">
            عبر واتساب أو أي تطبيق آخر في جوالك.
          </p>
        </div>
      )}
      <div role="group" aria-labelledby="ar-download-label">
        <p id="ar-download-label" className="mb-2 text-sm font-medium text-gray-200">
          {canShare ? "أو حمّله كملف" : "حمّل الباركود"}
        </p>
        <div className="grid grid-cols-3 gap-2 lg:grid-cols-1">
          {FORMATS.map(({ format, name, use, icon: Icon, color }) => (
            <button
              key={format}
              type="button"
              onClick={() => onDownload(format)}
              aria-disabled={isBusy}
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
    </>
  );
}

/** The line about the last file. */
export function FileNote({ file }: { file: LastFile }) {
  const isShared = file.target === "share";
  return (
    <p>
      <CheckCircle2 className="me-1.5 inline h-4 w-4 text-emerald-400" aria-hidden="true" />
      {!isShared && "بدأ التحميل. "}
      {!isShared && isMobileSafari() && "تجد الملف في تطبيق «الملفات»، في مجلد «التنزيلات». "}
      جرّب الباركود بكاميرا الجوال قبل الطباعة.
      {file.copy === "saved" && (
        <>
          {" "}
          حفظنا نسخة منه في{" "}
          <Link href={AR_CODES_PATH} className={linkClass}>
            باركوداتي
          </Link>
          .
        </>
      )}
      {file.copy === "failed" && (
        <span className="block text-amber-300">
          تعذّر حفظ نسخة منه في «باركوداتي».{" "}
          {isShared ? "أرسله" : "حمّله"} مرة أخرى لنحاول من جديد.
        </span>
      )}
    </p>
  );
}
