import { auth } from "@clerk/nextjs/server";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { KindBadge } from "@/components/ar/dashboard/kind-badge";
import { LocalDate } from "@/components/ar/dashboard/local-time";
import { primaryButtonClass, secondaryButtonClass } from "@/components/ar/styles";
import { DeleteQRButton } from "@/components/dashboard/delete-button";
import { getPresentType } from "@/lib/ar/destination";
import {
  formatScanCount,
  getDefaultCodeName,
  getTypeName,
  shortenAddress,
  summarizeCode,
} from "@/lib/ar/format";
import { AR_CODES_PATH, AR_GENERATOR_PATH, AR_SIGN_IN_PATH } from "@/lib/ar/paths";
import { AR_BULK_PATH } from "@/lib/bulk/paths";
import { getUserQRCodes } from "@/lib/qr-code-queries";
import { getSignInHref } from "@/lib/sign-in";

export const metadata: Metadata = { title: "باركوداتي" };

const DELETE_TEXT = {
  confirm:
    "هل تريد حذف هذا الباركود؟ لا يمكن التراجع عن الحذف. والباركود القابل للتعديل يتوقف عن العمل حتى لو كان مطبوعًا.",
  error: "تعذّر حذف الباركود. حاول مرة أخرى.",
  title: "حذف الباركود",
};

export default async function ArabicCodesPage() {
  const { userId } = await auth();
  if (!userId) redirect(getSignInHref(AR_CODES_PATH, AR_SIGN_IN_PATH));

  const codes = await getUserQRCodes(userId);
  if (codes.length === 0) {
    return (
      <div className="mx-auto max-w-md py-12 text-center">
        <h1 className="text-2xl font-bold text-white">باركوداتي</h1>
        <p className="mt-4 text-base leading-7 text-gray-300">
          لا يوجد باركود في قائمتك حتى الآن. أنشئ باركودًا قابلًا للتعديل، وستجده هنا مع عدد
          المسحات.
        </p>
        <Link href={AR_GENERATOR_PATH} className={`${primaryButtonClass} mt-6`}>
          إنشاء أول باركود
        </Link>
      </div>
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-white">باركوداتي</h1>
        <div className="flex flex-wrap gap-3">
          <Link href={AR_BULK_PATH} className={secondaryButtonClass}>
            إنشاء من قائمة
          </Link>
          <Link href={AR_GENERATOR_PATH} className={primaryButtonClass}>
            إنشاء باركود
          </Link>
        </div>
      </div>
      <ul className="mt-6 space-y-4">
        {codes.map((code) => {
          const summary = summarizeCode(code);
          const type = getPresentType(code);
          const name = code.name || getDefaultCodeName(type);
          const path = `${AR_CODES_PATH}/${code.id}`;
          return (
            <li
              key={code.id}
              className="flex flex-col gap-4 rounded-2xl border border-gray-800 bg-gray-900 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
            >
              <div className="min-w-0 flex-1">
                <h2 className="flex items-center gap-2">
                  <Link
                    href={path}
                    dir="auto"
                    className="truncate py-1 text-base font-semibold text-white hover:text-primary"
                  >
                    {name}
                  </Link>
                  <KindBadge isEditable={!code.isDirect} />
                </h2>
                <p
                  dir={summary.isAddress ? "ltr" : "auto"}
                  className="mt-1 truncate text-right text-sm text-gray-300"
                >
                  {summary.isAddress ? shortenAddress(summary.text) : summary.text}
                </p>
                <p className="mt-2 flex flex-wrap gap-x-4 text-sm text-gray-400">
                  {!code.isDirect && (
                    <span className="font-medium text-gray-200">
                      {formatScanCount(code._count.scans)}
                    </span>
                  )}
                  <span>{getTypeName(type)}</span>
                  <LocalDate value={code.createdAt.toISOString()} />
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Link
                  href={path}
                  aria-label={
                    code.isDirect ? `عرض وتحميل: ${name}` : `المسحات وتغيير الرابط: ${name}`
                  }
                  className={`${secondaryButtonClass} max-sm:flex-1`}
                >
                  {code.isDirect ? "عرض وتحميل" : "المسحات وتغيير الرابط"}
                </Link>
                <DeleteQRButton qrId={code.id} text={DELETE_TEXT} />
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
