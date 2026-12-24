import Link from "next/link";
import { Logo } from "@/components/brand/mark";
import { AR_CODES_PATH, AR_GENERATOR_PATH } from "@/lib/ar/paths";
import {
  GITHUB_REPOSITORY_URL,
  KAFLABS_PRIVACY_URL,
  KAFLABS_TERMS_URL,
  KAFLABS_URL,
  SUPPORT_EMAIL,
} from "@/lib/constants";

const itemClass =
  "inline-flex min-h-11 items-center text-sm text-gray-400 transition-colors hover:text-white";

export function ArabicFooter() {
  return (
    <footer className="border-t border-gray-800 bg-gray-950">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-start md:justify-between lg:px-8">
        <div className="max-w-sm">
          <span dir="ltr" className="inline-flex">
            <Logo size="sm" />
          </span>
          <p className="mt-3 text-sm leading-6 text-gray-400">
            باركود للروابط والواي فاي وواتساب والنصوص. أحد منتجات{" "}
            <a href={KAFLABS_URL} className="underline underline-offset-4 hover:text-white">
              <bdi>KafLabs</bdi>
            </a>
            .
          </p>
        </div>
        <ul className="grid grid-cols-2 gap-x-8 sm:grid-cols-3">
          <li>
            <Link href={AR_GENERATOR_PATH} className={itemClass}>
              إنشاء باركود
            </Link>
          </li>
          <li>
            <Link href={AR_CODES_PATH} className={itemClass}>
              باركوداتي
            </Link>
          </li>
          <li>
            <a href={`mailto:${SUPPORT_EMAIL}`} className={itemClass}>
              راسل الدعم
            </a>
          </li>
          <li>
            <a href={KAFLABS_PRIVACY_URL} hrefLang="en" className={itemClass}>
              سياسة الخصوصية (بالإنجليزية)
            </a>
          </li>
          <li>
            <a href={KAFLABS_TERMS_URL} hrefLang="en" className={itemClass}>
              شروط الاستخدام (بالإنجليزية)
            </a>
          </li>
          <li>
            <a href={GITHUB_REPOSITORY_URL} hrefLang="en" className={itemClass}>
              الكود المصدري
            </a>
          </li>
        </ul>
      </div>
    </footer>
  );
}
