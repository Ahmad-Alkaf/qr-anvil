"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Download, Loader2, Save, AlertCircle, CheckCircle2 } from "lucide-react";
import { QRPreview, type QRPreviewText } from "@/components/qr/qr-preview";
import { MAX_DESTINATION_LENGTH, type QRStyle } from "@/lib/qr";
import {
  renderQRBlob,
  downloadBlob,
  type DownloadFormat,
  type ErrorCorrection,
} from "@/lib/qr-export";
import {
  getRenderErrorMessage,
  type RenderErrorContext,
} from "@/lib/qr-styling-options";

export interface QRCodeActionsText {
  /** The English preview text when it is not set. */
  preview?: QRPreviewText;
  describeDownloadError: (error: unknown, context: RenderErrorContext) => string;
  name: string;
  namePlaceholder: (type: string) => string;
  nameHelp: string;
  destination: string;
  destinationHelp: string;
  save: string;
  saved: string;
  /** `status` is null when no answer came. `detail` is the English text of the API. */
  describeSaveError: (status: number | null, detail?: string) => string;
}

const ENGLISH_TEXT: QRCodeActionsText = {
  describeDownloadError: (error, context) =>
    getRenderErrorMessage(error, context) ??
    "Failed to render the QR code. Please try again.",
  name: "Name",
  namePlaceholder: (type) => `${type} QR Code`,
  nameHelp: "A label for your dashboard. It is not encoded in the QR code.",
  destination: "Destination URL",
  destinationHelp:
    "Change where scans go without reprinting the QR code. The change applies to the next scan.",
  save: "Save changes",
  saved: "Saved",
  describeSaveError: (_status, detail) => detail || "Failed to save changes",
};

/** Replaces the address field of the browser for another language. */
export interface AddressFormat {
  /** Checks the typed address before it is sent. */
  parse: (value: string) => { address: string } | { error: string };
  /** The text in the field for a stored address. */
  show: (address: string) => string;
}

export interface QRCodeActionsProps {
  id: string;
  type: string;
  qrData: string;
  isDirect: boolean;
  name: string | null;
  destinationUrl: string | null;
  fgColor: string;
  bgColor: string;
  errorCorrection: ErrorCorrection;
  style: QRStyle;
  logoImage: string | null;
  text?: QRCodeActionsText;
  addressFormat?: AddressFormat;
}

const FORMATS: { format: DownloadFormat; label: string }[] = [
  { format: "png", label: "PNG" },
  { format: "svg", label: "SVG" },
  { format: "pdf", label: "PDF" },
];

const inputClass =
  "w-full rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm max-sm:text-base shadow-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 dark:border-gray-700 dark:bg-gray-800 dark:text-white";

export function QRCodeActions({
  text = ENGLISH_TEXT,
  addressFormat,
  ...props
}: QRCodeActionsProps) {
  const router = useRouter();
  const [downloading, setDownloading] = useState<DownloadFormat | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const [name, setName] = useState(props.name ?? "");
  const showAddress = addressFormat?.show ?? ((address: string) => address);
  const [destinationUrl, setDestinationUrl] = useState(() =>
    showAddress(props.destinationUrl ?? ""),
  );
  // The field text of the stored address, or null when a failed save leaves
  // it unknown.
  const [savedDestination, setSavedDestination] = useState<string | null>(
    destinationUrl,
  );
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function handleDownload(format: DownloadFormat) {
    if (downloading) return;
    setDownloading(format);
    setDownloadError(null);
    try {
      const blob = await renderQRBlob({
        data: props.qrData,
        format,
        fgColor: props.fgColor,
        bgColor: props.bgColor,
        errorCorrection: props.errorCorrection,
        dotType: props.style.dotType,
        cornerSquareType: props.style.cornerSquareType,
        cornerDotType: props.style.cornerDotType,
        logoImage: props.logoImage,
        logoSize: props.style.logoSize,
        logoMargin: props.style.logoMargin,
        logoOverscan: props.style.logoOverscan,
      });
      downloadBlob(blob, `qr-anvil-${props.type.toLowerCase()}.${format}`);
    } catch (renderError) {
      setDownloadError(
        text.describeDownloadError(renderError, {
          hasLogo: !!props.logoImage,
          level: props.errorCorrection,
          editable: false,
        }),
      );
    } finally {
      setDownloading(null);
    }
  }

  async function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaveMessage(null);

    // Send the destination only when it changed, so a new name does not
    // depend on the address check and does not write back an old address.
    const destination = destinationUrl.trim();
    const sendsDestination = !props.isDirect && destination !== savedDestination;
    const body: Record<string, string> = { name: name.trim() };
    if (sendsDestination) {
      const parsed = addressFormat?.parse(destination) ?? { address: destination };
      if ("error" in parsed) {
        setSaveMessage({ ok: false, text: parsed.error });
        return;
      }
      body.destinationUrl = parsed.address;
    }
    setSaving(true);

    // The server can have stored the address when its answer is lost, so the
    // next save sends the destination again.
    const markDestinationUnknown = () => {
      if (sendsDestination) setSavedDestination(null);
    };

    try {
      const res = await fetch(`/api/qr/${props.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status >= 500) markDestinationUnknown();
        const detail =
          data?.details?.properties?.destinationUrl?.errors?.[0] ??
          data?.details?.properties?.name?.errors?.[0];
        setSaveMessage({
          ok: false,
          text: text.describeSaveError(res.status, detail || data.error),
        });
        return;
      }
      if (typeof data.destinationUrl === "string") {
        // Show the stored address, but keep an edit made during the save.
        const stored = showAddress(data.destinationUrl);
        setSavedDestination(stored);
        setDestinationUrl((current) =>
          current.trim() === destination ? stored : current,
        );
      } else {
        markDestinationUnknown();
      }
      setSaveMessage({ ok: true, text: text.saved });
      router.refresh();
    } catch {
      markDestinationUnknown();
      setSaveMessage({ ok: false, text: text.describeSaveError(null) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-8 grid gap-6 lg:grid-cols-[auto_1fr]">
      {/* Preview and download */}
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-gray-900">
        <QRPreview
          value={props.qrData}
          size={200}
          fgColor={props.fgColor}
          bgColor={props.bgColor}
          level={props.errorCorrection}
          dotType={props.style.dotType}
          cornerSquareType={props.style.cornerSquareType}
          cornerDotType={props.style.cornerDotType}
          logoImage={props.logoImage}
          logoSize={props.style.logoSize}
          logoMargin={props.style.logoMargin}
          logoOverscan={props.style.logoOverscan}
          editable={false}
          text={text.preview}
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
        {downloadError && (
          <p role="alert" className="text-xs text-red-600 dark:text-red-400">
            {downloadError}
          </p>
        )}
      </div>

      {/* Edit form */}
      <form
        onSubmit={handleSave}
        noValidate={!!addressFormat}
        className="space-y-4 rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-gray-900"
      >
        <div>
          <label
            htmlFor="qr-name"
            className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300"
          >
            {text.name}
          </label>
          <input
            id="qr-name"
            type="text"
            maxLength={255}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={text.namePlaceholder(props.type)}
            className={inputClass}
          />
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            {text.nameHelp}
          </p>
        </div>

        {!props.isDirect && (
          <div>
            <label
              htmlFor="qr-destination"
              className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              {text.destination}
            </label>
            <input
              id="qr-destination"
              type="url"
              dir="ltr"
              required
              maxLength={MAX_DESTINATION_LENGTH}
              value={destinationUrl}
              onChange={(e) => setDestinationUrl(e.target.value)}
              placeholder="https://example.com"
              className={inputClass}
            />
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {text.destinationHelp}
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white max-sm:min-h-11 shadow-sm transition-colors hover:bg-primary-dark disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            {text.save}
          </button>
          {saveMessage && (
            <span
              role="status"
              className={`inline-flex items-center gap-1 text-sm ${
                saveMessage.ok
                  ? "text-green-600 dark:text-green-400"
                  : "text-red-600 dark:text-red-400"
              }`}
            >
              {saveMessage.ok ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" />
              )}
              {saveMessage.text}
            </span>
          )}
        </div>
      </form>
    </div>
  );
}
