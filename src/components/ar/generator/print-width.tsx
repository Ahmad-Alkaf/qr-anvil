import { getPrintWidth, USUAL_WIDTH_CM } from "@/lib/ar/print-width";
import type { ErrorCorrection } from "@/lib/qr-export";
import { linkClass } from "../styles";

interface PrintWidthProps {
  /** The text in the code. */
  content: string;
  level: ErrorCorrection;
  /** Set when the code can become an editable one, which is always small. */
  onMakeEditable?: () => void;
}

/** Tells the size for the printer when the code has a long content, or that
 * only an editable code can have it. The line changes while the user types, so
 * a screen reader does not announce it. */
export function PrintWidth({ content, level, onMakeEditable }: PrintWidthProps) {
  const width = getPrintWidth(content, level);
  const isTooLong = width === null;
  // For a type without editable codes, the text in the preview says enough.
  if (isTooLong ? !onMakeEditable : width <= USUAL_WIDTH_CM) return null;
  const button = (
    <button type="button" onClick={onMakeEditable} className={linkClass}>
      حوّله إلى باركود قابل للتعديل
    </button>
  );
  return (
    <p className="text-sm leading-6 text-amber-300">
      {isTooLong ? (
        <>لا يتسع الباركود العادي لهذا المحتوى. {button} فيفتحه كاملًا ويبقى صغيرًا.</>
      ) : (
        <>
          للطباعة: اجعل عرض الباركود {`${width}\u00a0سم`} أو أكثر لأن محتواه طويل
          {onMakeEditable ? <>، أو {button} فيبقى صغيرًا مهما طال المحتوى.</> : "."}
        </>
      )}
    </p>
  );
}
