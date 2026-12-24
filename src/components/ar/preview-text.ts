import type { QRPreviewText } from "@/components/qr/qr-preview";
import { describeRenderError } from "@/lib/ar/messages";

export const AR_PREVIEW_TEXT: QRPreviewText = {
  empty: "سيظهر الباركود هنا",
  describeError: describeRenderError,
};
