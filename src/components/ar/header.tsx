"use client";

import { UserButton } from "@clerk/nextjs";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { Logo } from "@/components/brand/mark";
import { clearDraft } from "@/lib/ar/draft";
import {
  AR_CODES_PATH,
  AR_GENERATOR_PATH,
  AR_HOME_PATH,
  AR_SIGN_IN_PATH,
  getEnglishPath,
} from "@/lib/ar/paths";
import { onSignOutElsewhere, tellSignOut } from "@/lib/ar/sign-out-signal";
import { getSessionStorage } from "@/lib/generator-draft";
import { getSignInHref } from "@/lib/sign-in";
import { useAccount } from "./use-account";

const itemClass =
  "inline-flex min-h-11 items-center rounded-lg px-2.5 text-sm font-medium text-gray-300 transition-colors hover:bg-gray-800 hover:text-white focus-visible:outline-2 focus-visible:outline-primary-light max-[359px]:px-1 max-[359px]:text-xs sm:px-4";

function forgetDraft() {
  const storage = getSessionStorage();
  if (storage) clearDraft(storage);
}

export function ArabicHeader() {
  const { state, isSigningOut } = useAccount();
  const pathname = usePathname();

  // The next person at this device must not get the work of this user, in this
  // tab and in the other tabs.
  useEffect(() => {
    if (!isSigningOut) return;
    forgetDraft();
    tellSignOut();
  }, [isSigningOut]);
  useEffect(() => onSignOutElsewhere(forgetDraft), []);

  return (
    <header className="sticky top-0 z-50 border-b border-gray-800/60 bg-gray-950/80 backdrop-blur-lg">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-4 max-[359px]:px-3 sm:px-6 lg:px-8">
        <Link
          href={AR_HOME_PATH}
          className="inline-flex min-h-11 shrink-0 items-center"
          dir="ltr"
        >
          <Logo className="max-sm:gap-2" />
        </Link>
        <nav aria-label="القائمة الرئيسية" className="flex items-center sm:gap-1">
          {/* A plain link: the other language has its own root layout. */}
          <a
            href={getEnglishPath(pathname)}
            lang="en"
            hrefLang="en"
            dir="ltr"
            className={itemClass}
          >
            English
          </a>
          {state === "signed-in" ? (
            <>
              <Link href={AR_CODES_PATH} className={itemClass}>
                باركوداتي
              </Link>
              <UserButton appearance={{ elements: { avatarBox: "h-9 w-9" } }} />
            </>
          ) : (
            <Link
              href={getSignInHref(AR_GENERATOR_PATH, AR_SIGN_IN_PATH)}
              className={itemClass}
            >
              تسجيل الدخول
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
