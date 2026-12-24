import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { QRPreview, type QRPreviewText } from "@/components/qr/qr-preview";
import type { QRStyle } from "@/lib/qr";
import {
  renderQRBlob,
  downloadBlob,
  type DownloadFormat,
  type ErrorCorrection,
} from "@/lib/qr-export";
import type { RenderErrorContext } from "@/lib/qr-styling-options";

/** What the image of a saved code needs. */
export interface CodeImage {
  type: string;
  qrData: string;
  fgColor: string;
  bgColor: string;
  errorCorrection: ErrorCorrection;
  style: QRStyle;
  logoImage: string | null;
}

interface CodeDownloadsProps {
  code: CodeImage;
  /** The English preview text when it is not set. */
  previewText?: QRPreviewText;
  describeError: (error: unknown, context: RenderErrorContext) => string;
  isVectorPdf?: boolean;
}

const FORMATS: { format: DownloadFormat; label: string }[] = [
  { format: "png", label: "PNG" },
  { format: "svg", label: "SVG" },
  { format: "pdf", label: "PDF" },
];

/** The preview of a saved code, and its files. */
export function CodeDownloads({
  code,
  previewText,
  describeError,
  isVectorPdf,
}: CodeDownloadsProps) {
  const [downloading, setDownloading] = useState<DownloadFormat | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { qrData, fgColor, bgColor, errorCorrection, style, logoImage } = code;

  async function handleDownload(format: DownloadFormat) {
    if (downloading) return;
    setDownloading(format);
    setError(null);
    try {
      const blob = await renderQRBlob({
        data: qrData,
        format,
        fgColor,
        bgColor,
        errorCorrection,
        logoImage,
        ...style,
        isVectorPdf,
      });
      downloadBlob(blob, `qr-anvil-${code.type.toLowerCase()}.${format}`);
    } catch (renderError) {
      setError(
        describeError(renderError, {
          hasLogo: !!logoImage,
          level: errorCorrection,
          editable: false,
        }),
      );
    } finally {
      setDownloading(null);
    }
  }

  return (
    <div className="flex flex-col items-center gap-4 rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-gray-900">
      <QRPreview
        value={qrData}
        size={200}
        fgColor={fgColor}
        bgColor={bgColor}
        level={errorCorrection}
        logoImage={logoImage}
        {...style}
        editable={false}
        text={previewText}
      />
      <div className="flex gap-2">
        {FORMATS.map(({ format, label }) => (
          <button
            key={format}
            type="button"
            onClick={() => handleDownload(format)}
            disabled={!!downloading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700 max-sm:min-h-11 transition-colors hover:border-primary hover:text-primary disabled:opacity-50 dark:border-gray-700 dark:text-gray-300"
          >
            {downloading === format ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            {label}
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
