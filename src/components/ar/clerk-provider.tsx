"use client";

import { ClerkProvider } from "@clerk/nextjs";
import { dark } from "@clerk/ui/themes";
import type { ReactNode } from "react";
import { arabicClerkText } from "@/lib/ar/clerk-text";
import {
  AR_GENERATOR_PATH,
  AR_HOME_PATH,
  AR_SIGN_IN_PATH,
  AR_SIGN_UP_PATH,
} from "@/lib/ar/paths";

/** A client component: the Arabic text goes into a script that the browser
 * keeps, and not into the HTML of each page. */
export function ArabicClerkProvider({ children }: { children: ReactNode }) {
  return (
    <ClerkProvider
      localization={arabicClerkText}
      appearance={{
        theme: dark,
        variables: { fontFamily: "inherit" },
        options: { logoLinkUrl: AR_HOME_PATH },
      }}
      signInUrl={AR_SIGN_IN_PATH}
      signUpUrl={AR_SIGN_UP_PATH}
      signInFallbackRedirectUrl={AR_GENERATOR_PATH}
      signUpFallbackRedirectUrl={AR_GENERATOR_PATH}
      afterSignOutUrl={AR_HOME_PATH}
    >
      {children}
    </ClerkProvider>
  );
}
