import type { Metadata } from "next";
import Link from "next/link";
import { primaryButtonClass } from "@/components/ar/styles";
import { AR_GENERATOR_PATH } from "@/lib/ar/paths";

export const metadata: Metadata = {
  title: "الصفحة غير موجودة",
};

export default function ArabicNotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-center">
      <h1 className="text-2xl font-bold text-white sm:text-3xl">لم نجد هذه الصفحة</h1>
      <p className="mt-3 max-w-md text-base leading-7 text-gray-300">
        ربما تغيّر الرابط أو حُذف الباركود.
      </p>
      <Link href={AR_GENERATOR_PATH} className={`${primaryButtonClass} mt-8`}>
        إنشاء باركود
      </Link>
    </div>
  );
}
