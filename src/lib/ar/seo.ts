import type { Metadata } from "next";
import { SITE_NAME, SITE_URL } from "@/lib/constants";
import {
  faqJsonLd,
  howToJsonLd,
  jsonLdGraph,
  webApplicationJsonLd,
  webPageJsonLd,
} from "@/lib/seo";
import { AR_DESCRIPTION, AR_FAQS, AR_HEADING, AR_STEPS, AR_TITLE } from "./content";
import { AR_HOME_PATH } from "./paths";

/** Date the text of the Arabic page last changed. */
export const AR_LAST_MODIFIED = new Date("2026-12-24");

/** The languages of the main page, for the sitemap. */
export const HOME_LANGUAGES = {
  ar: `${SITE_URL}${AR_HOME_PATH}`,
  en: SITE_URL,
  "x-default": SITE_URL,
};

/** A file, not a route: the image library of Next.js does not join Arabic
 * letters. */
export const AR_OG_IMAGE = {
  url: "/og/ar.png",
  width: 1200,
  height: 630,
  alt: `${AR_HEADING} - ${SITE_NAME}`,
  type: "image/png",
};

export const AR_HOME_METADATA: Metadata = {
  title: { absolute: `${AR_TITLE} | ${SITE_NAME}` },
  description: AR_DESCRIPTION,
  alternates: { canonical: AR_HOME_PATH },
  openGraph: {
    type: "website",
    locale: "ar_SA",
    url: `${SITE_URL}${AR_HOME_PATH}`,
    siteName: SITE_NAME,
    title: AR_TITLE,
    description: AR_DESCRIPTION,
    images: [AR_OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: AR_TITLE,
    description: AR_DESCRIPTION,
    images: [AR_OG_IMAGE],
  },
};

export function arabicHomeJsonLd() {
  const pageUrl = `${SITE_URL}${AR_HOME_PATH}`;
  const appId = `${pageUrl}#app`;
  return jsonLdGraph(
    {
      ...webPageJsonLd({
        path: AR_HOME_PATH,
        name: AR_TITLE,
        description: AR_DESCRIPTION,
        dateModified: AR_LAST_MODIFIED,
        inLanguage: "ar",
      }),
      about: { "@id": appId },
    },
    {
      ...webApplicationJsonLd(),
      "@id": appId,
      alternateName: AR_HEADING,
      url: pageUrl,
      description: AR_DESCRIPTION,
      browserRequirements: "يحتاج إلى JavaScript، ويعمل في المتصفحات الحديثة.",
      inLanguage: ["ar", "en"],
      image: `${SITE_URL}${AR_OG_IMAGE.url}`,
      featureList: [
        "باركود للروابط والواي فاي وواتساب والنصوص",
        "ألوان وأشكال وشعار في الوسط",
        "تحميل بصيغة PNG وSVG وPDF",
        "باركود قابل للتعديل: تغيير الرابط بعد الطباعة وعدد المسحات",
      ],
    },
    howToJsonLd(
      "كيف تحوّل الرابط إلى باركود؟",
      AR_STEPS.map(({ title, description }) => `${title}. ${description}`),
      AR_DESCRIPTION,
      { step: "الخطوة", tool: SITE_NAME },
    ),
    faqJsonLd(AR_FAQS),
  );
}
