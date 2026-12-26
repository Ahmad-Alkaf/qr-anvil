import type { Metadata } from "next";
import { AR_OG_IMAGE } from "@/lib/ar/seo";
import { SITE_NAME, SITE_URL } from "@/lib/constants";
import {
  breadcrumbJsonLd,
  faqJsonLd,
  howToJsonLd,
  jsonLdGraph,
  pageSocialMetadata,
  webPageJsonLd,
} from "@/lib/seo";
import { AR_BULK_CONTENT, EN_BULK_CONTENT, type BulkPageContent } from "./page-content";
import { AR_BULK_PATH, BULK_PATH } from "./paths";

/** Date the text of the two pages last changed. */
export const BULK_LAST_MODIFIED = new Date("2026-12-26");

/** The languages of the page, for its metadata and for the sitemap. */
export const BULK_LANGUAGES = {
  ar: `${SITE_URL}${AR_BULK_PATH}`,
  en: `${SITE_URL}${BULK_PATH}`,
  "x-default": `${SITE_URL}${BULK_PATH}`,
};

export const EN_BULK_METADATA: Metadata = {
  title: EN_BULK_CONTENT.title,
  description: EN_BULK_CONTENT.description,
  alternates: { canonical: BULK_PATH, languages: BULK_LANGUAGES },
  ...pageSocialMetadata({
    path: BULK_PATH,
    title: `${EN_BULK_CONTENT.title} | ${SITE_NAME}`,
    description: EN_BULK_CONTENT.description,
  }),
};

export const AR_BULK_METADATA: Metadata = {
  title: AR_BULK_CONTENT.title,
  description: AR_BULK_CONTENT.description,
  alternates: { canonical: AR_BULK_PATH, languages: BULK_LANGUAGES },
  openGraph: {
    type: "website",
    locale: "ar_SA",
    url: `${SITE_URL}${AR_BULK_PATH}`,
    siteName: SITE_NAME,
    title: AR_BULK_CONTENT.title,
    description: AR_BULK_CONTENT.description,
    images: [AR_OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: AR_BULK_CONTENT.title,
    description: AR_BULK_CONTENT.description,
    images: [AR_OG_IMAGE],
  },
};

const PAGES = {
  en: {
    content: EN_BULK_CONTENT,
    path: BULK_PATH,
    home: { name: "Home", path: "/" },
    browser: "Requires JavaScript and a modern web browser.",
    labels: undefined,
  },
  ar: {
    content: AR_BULK_CONTENT,
    path: AR_BULK_PATH,
    home: { name: "الصفحة الرئيسية", path: "/ar" },
    browser: "يحتاج إلى JavaScript، ويعمل في المتصفحات الحديثة.",
    labels: { step: "الخطوة", tool: SITE_NAME },
  },
} satisfies Record<string, { content: BulkPageContent; [key: string]: unknown }>;

export function bulkJsonLd(language: keyof typeof PAGES) {
  const { content, path, home, browser, labels } = PAGES[language];
  const { heading, description, steps, stepsHeading, faqs } = content;
  return jsonLdGraph(
    webPageJsonLd({
      path,
      name: heading,
      description,
      dateModified: BULK_LAST_MODIFIED,
      inLanguage: language,
    }),
    {
      "@type": "WebApplication",
      name: `${SITE_NAME}: ${heading}`,
      url: `${SITE_URL}${path}`,
      description,
      applicationCategory: "UtilityApplication",
      operatingSystem: "Any",
      browserRequirements: browser,
      isAccessibleForFree: true,
      inLanguage: language,
    },
    breadcrumbJsonLd([home, { name: heading, path }]),
    howToJsonLd(
      stepsHeading,
      steps.map(({ title, text }) => `${title}. ${text}`),
      description,
      labels,
    ),
    faqJsonLd(faqs),
  );
}
