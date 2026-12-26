import { describe, expect, it } from "vitest";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { SITE_URL } from "@/lib/constants";
import { GUIDE_SLUGS } from "@/lib/guide-content";
import { QR_TYPE_SLUGS } from "@/lib/qr-type-content";

const STATIC_PATHS = [
  "/",
  "/ar",
  "/bulk-qr-code-generator",
  "/ar/bulk-qr-code-generator",
  "/qr-types",
  "/guides",
  "/qr-code-scanner",
  "/support",
  "/about",
  "/privacy",
  "/terms",
];

describe("sitemap", () => {
  it("includes every public canonical page once", () => {
    const paths = sitemap().map(({ url }) => {
      const path = new URL(url).pathname;
      return path === "/" ? path : path.replace(/\/$/, "");
    });
    const expectedPaths = [
      ...STATIC_PATHS,
      ...QR_TYPE_SLUGS.map((slug) => `/qr-types/${slug}`),
      ...GUIDE_SLUGS.map((slug) => `/guides/${slug}`),
    ];

    expect(paths).toHaveLength(26);
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths.sort()).toEqual(expectedPaths.sort());
  });

  it("keeps guide dates separate from the updated public copy", () => {
    for (const { url, lastModified } of sitemap()) {
      const path = new URL(url).pathname;
      if (path === "/qr-code-scanner") {
        expect(new Date(lastModified as string | Date).toISOString()).toBe("2026-12-09T00:00:00.000Z");
        continue;
      }
      if (path === "/ar") {
        expect(new Date(lastModified as string | Date).toISOString()).toBe("2026-12-24T00:00:00.000Z");
        continue;
      }
      if (path.endsWith("/bulk-qr-code-generator")) {
        expect(new Date(lastModified as string | Date).toISOString()).toBe("2026-12-26T00:00:00.000Z");
        continue;
      }
      const guideDates: Record<string, string> = {
        "/guides": "2026-12-12T00:00:00.000Z",
        "/guides/how-to-scan-a-qr-code": "2026-12-11T00:00:00.000Z",
        "/guides/direct-vs-tracked-qr-codes": "2026-12-12T00:00:00.000Z",
        "/guides/how-to-test-a-qr-code": "2026-12-09T00:00:00.000Z",
      };
      const expectedDate = path === "/guides" || path.startsWith("/guides/")
        ? (guideDates[path] ?? "2026-09-12T00:00:00.000Z")
        : "2026-09-14T00:00:00.000Z";

      expect(new Date(lastModified as string | Date).toISOString()).toBe(expectedDate);
    }
  });

  it("connects each page with an Arabic page in both directions", () => {
    const pairs = [
      { en: SITE_URL, ar: `${SITE_URL}/ar` },
      {
        en: `${SITE_URL}/bulk-qr-code-generator`,
        ar: `${SITE_URL}/ar/bulk-qr-code-generator`,
      },
    ];
    const entries = sitemap().filter(({ alternates }) => alternates);
    expect(entries.map(({ url }) => url)).toEqual(pairs.flatMap(({ en, ar }) => [en, ar]));
    for (const { url, alternates } of entries) {
      const { en, ar } = pairs.find((pair) => pair.en === url || pair.ar === url)!;
      expect(alternates).toEqual({ languages: { ar, en, "x-default": en } });
    }
  });

  it("does not list a page that robots.txt closes", () => {
    const { rules } = robots();
    const closed = [rules].flat().flatMap(({ disallow }) => disallow ?? []);
    expect(closed).toEqual(
      expect.arrayContaining(["/ar/dashboard", "/ar/sign-in", "/ar/sign-up"]),
    );
    for (const { url } of sitemap()) {
      const { pathname } = new URL(url);
      expect(closed.filter((path) => pathname.startsWith(path))).toEqual([]);
    }
  });
});
