import type { Metadata } from "next";
import { Fraunces, Outfit, Rubik } from "next/font/google";
import "./ar.css";
import { ArabicClerkProvider } from "@/components/ar/clerk-provider";
import { ArabicFooter } from "@/components/ar/footer";
import { ArabicHeader } from "@/components/ar/header";
import { JsonLd } from "@/components/seo/json-ld";
import { AR_DESCRIPTION } from "@/lib/ar/content";
import { AR_OG_IMAGE } from "@/lib/ar/seo";
import { SITE_NAME } from "@/lib/constants";
import { jsonLdGraph, organizationJsonLd, webSiteJsonLd } from "@/lib/seo";
import { SITE_METADATA, SITE_VIEWPORT } from "@/lib/site-metadata";

// The local fallback fonts of Outfit have Arabic letters of their own, which
// would show in place of Rubik.
const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
  display: "swap",
  adjustFontFallback: false,
});

const rubik = Rubik({
  variable: "--font-rubik",
  subsets: ["arabic"],
  display: "swap",
});

// Only the wordmark uses it.
const fraunces = Fraunces({
  variable: "--font-fraunces",
  weight: "700",
  subsets: ["latin"],
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  ...SITE_METADATA,
  title: { default: SITE_NAME, template: `%s | ${SITE_NAME}` },
  description: AR_DESCRIPTION,
  // Without it, the pages get the English image of the folder above.
  openGraph: { type: "website", locale: "ar_SA", siteName: SITE_NAME, images: [AR_OG_IMAGE] },
  twitter: { card: "summary_large_image", images: [AR_OG_IMAGE] },
};

export const viewport = SITE_VIEWPORT;

/** The root layout of the Arabic pages. */
export default function ArabicRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="ar"
      dir="rtl"
      data-scroll-behavior="smooth"
      className={`dark ${outfit.variable} ${rubik.variable} ${fraunces.variable} h-full antialiased`}
    >
      <head>
        <JsonLd data={jsonLdGraph(organizationJsonLd(), webSiteJsonLd())} />
      </head>
      <body className="flex min-h-full flex-col font-sans">
        <ArabicClerkProvider>
          <ArabicHeader />
          <main className="flex-1">{children}</main>
          <ArabicFooter />
        </ArabicClerkProvider>
      </body>
    </html>
  );
}
