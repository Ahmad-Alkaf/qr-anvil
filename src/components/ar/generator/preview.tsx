import { AR_PREVIEW_TEXT } from "@/components/ar/preview-text";
import { QRPreview } from "@/components/qr/qr-preview";
import { getBackground } from "@/lib/ar/api";
import type { Design } from "@/lib/ar/draft";
import { cn } from "@/lib/utils";

/** Fits in a phone of 320 px with the paddings of the card. The white frame of
 * the preview adds 32 px: the box keeps that space, so nothing moves when the
 * code replaces the empty box. */
const PREVIEW_SIZE = 220;
const boxClass = "relative grid min-h-63 min-w-63 place-items-center";

interface PreviewProps {
  /** The text in the code, or "" when there is no content. */
  data: string;
  design: Design;
  logo: string | null;
  /** The code is only an example of the design: nobody may scan it. */
  isSample: boolean;
}

export function Preview({ data, design, logo, isSample }: PreviewProps) {
  return (
    <div className={boxClass}>
      <div className={cn(isSample && "opacity-25")} aria-hidden={isSample}>
        <QRPreview
          value={data}
          size={PREVIEW_SIZE}
          fgColor={design.foreground}
          bgColor={getBackground(design)}
          level={design.errorCorrection}
          dotType={design.dotType}
          cornerSquareType={design.cornerSquareType}
          cornerDotType={design.cornerDotType}
          logoImage={logo}
          logoSize={design.logoSize}
          logoMargin={design.logoMargin}
          logoOverscan={design.logoOverscan}
          text={AR_PREVIEW_TEXT}
        />
      </div>
      {isSample && (
        <p className="absolute inset-x-0 top-1/2 -translate-y-1/2 bg-gray-950 px-4 py-5 text-center text-sm leading-6 text-gray-200">
          هذه معاينة للشكل فقط.
          <br />
          يظهر الباركود الحقيقي بعد إنشائه.
        </p>
      )}
    </div>
  );
}
