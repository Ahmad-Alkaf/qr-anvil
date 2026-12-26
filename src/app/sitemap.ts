import { AR_LAST_MODIFIED, HOME_LANGUAGES } from "@/lib/ar/seo";
import { AR_BULK_PATH, BULK_PATH } from "@/lib/bulk/paths";
import { BULK_LANGUAGES, BULK_LAST_MODIFIED } from "@/lib/bulk/seo";
import { SITE_URL } from "@/lib/constants";
import {
  GUIDE_PAGES,
  GUIDE_SLUGS,
  GUIDES_INDEX_LAST_MODIFIED,
  GUIDES_LAST_MODIFIED,
} from "@/lib/guide-content";
import { QR_TYPE_SLUGS } from "@/lib/qr-type-content";
import { CONTENT_LAST_MODIFIED, SCANNER_LAST_MODIFIED } from "@/lib/seo";
import type { MetadataRoute } from "next";

// lastModified is a fixed date so crawlers can trust it. A value that changes
// on every build tells search engines nothing. Bump CONTENT_LAST_MODIFIED in
// src/lib/seo.ts when public copy changes; SCANNER_LAST_MODIFIED is the
// date of /qr-code-scanner alone.
//
// Not listed on purpose: /pricing (redirects to /support), /sign-in, /sign-up,
// /dashboard (also below /ar), /r/*.
export default function sitemap(): MetadataRoute.Sitemap {
  const staticPages: MetadataRoute.Sitemap = [
    {
      url: SITE_URL,
      lastModified: CONTENT_LAST_MODIFIED,
      changeFrequency: "weekly",
      priority: 1.0,
      alternates: { languages: HOME_LANGUAGES },
    },
    {
      url: HOME_LANGUAGES.ar,
      lastModified: AR_LAST_MODIFIED,
      changeFrequency: "weekly",
      priority: 1.0,
      alternates: { languages: HOME_LANGUAGES },
    },
    {
      url: `${SITE_URL}/qr-types`,
      lastModified: CONTENT_LAST_MODIFIED,
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/guides`,
      lastModified: GUIDES_INDEX_LAST_MODIFIED,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${SITE_URL}/qr-code-scanner`,
      lastModified: SCANNER_LAST_MODIFIED,
      changeFrequency: "monthly",
      priority: 0.9,
    },
    ...[BULK_PATH, AR_BULK_PATH].map((path) => ({
      url: `${SITE_URL}${path}`,
      lastModified: BULK_LAST_MODIFIED,
      changeFrequency: "monthly" as const,
      priority: 0.9,
      alternates: { languages: BULK_LANGUAGES },
    })),
    {
      url: `${SITE_URL}/support`,
      lastModified: CONTENT_LAST_MODIFIED,
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: `${SITE_URL}/about`,
      lastModified: CONTENT_LAST_MODIFIED,
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${SITE_URL}/privacy`,
      lastModified: CONTENT_LAST_MODIFIED,
      changeFrequency: "yearly",
      priority: 0.3,
    },
    {
      url: `${SITE_URL}/terms`,
      lastModified: CONTENT_LAST_MODIFIED,
      changeFrequency: "yearly",
      priority: 0.3,
    },
  ];

  const qrTypePages: MetadataRoute.Sitemap = QR_TYPE_SLUGS.map((slug) => ({
    url: `${SITE_URL}/qr-types/${slug}`,
    lastModified: CONTENT_LAST_MODIFIED,
    changeFrequency: "monthly" as const,
    priority: 0.9,
  }));

  const guidePages: MetadataRoute.Sitemap = GUIDE_SLUGS.map((slug) => ({
    url: `${SITE_URL}/guides/${slug}`,
    lastModified: GUIDE_PAGES[slug].lastModified ?? GUIDES_LAST_MODIFIED,
    changeFrequency: "monthly" as const,
    priority: 0.7,
  }));

  return [...staticPages, ...qrTypePages, ...guidePages];
}
