"use client";

import { AR_PREVIEW_TEXT } from "@/components/ar/preview-text";
import {
  QRCodeActions,
  type AddressFormat,
  type QRCodeActionsProps,
  type QRCodeActionsText,
} from "@/components/dashboard/qr-code-actions";
import { getDefaultCodeName } from "@/lib/ar/format";
import { parseLink, toReadableAddress } from "@/lib/ar/link";
import { describeApiError, describeRenderError, FORM_PROBLEM_TEXT } from "@/lib/ar/messages";
import type { QRTypeValue } from "@/lib/qr";

const TEXT: QRCodeActionsText = {
  preview: AR_PREVIEW_TEXT,
  describeDownloadError: describeRenderError,
  name: "اسم الباركود",
  namePlaceholder: (type) => getDefaultCodeName(type as QRTypeValue),
  nameHelp: "يظهر لك وحدك في قائمتك، ولا يظهر عند المسح.",
  destination: "الرابط الذي يفتحه الباركود",
  destinationHelp:
    "غيّره متى شئت. يبقى الباركود المطبوع كما هو، ويفتح المسح التالي الرابط الجديد.",
  save: "حفظ التغييرات",
  saved: "تم الحفظ",
  describeSaveError: (status) => describeApiError(status),
};

const ADDRESS_FORMAT: AddressFormat = {
  parse: (value) => {
    const link = parseLink(value);
    if (link.status === "ok") return { address: link.address };
    if (link.status === "empty") return { error: "اكتب الرابط الجديد." };
    return {
      error:
        link.problem === "not-a-link"
          ? "هذا ليس رابطًا كاملًا. اكتبه مثل: example.com."
          : FORM_PROBLEM_TEXT[link.problem],
    };
  },
  show: toReadableAddress,
};

/** The shared editor of a saved code, in Arabic. */
export function ArabicCodeEditor(props: Omit<QRCodeActionsProps, "text" | "addressFormat">) {
  return <QRCodeActions {...props} text={TEXT} addressFormat={ADDRESS_FORMAT} />;
}
