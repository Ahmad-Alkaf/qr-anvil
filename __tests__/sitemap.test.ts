import { describe, expect, it } from "vitest";
import sitemap from "@/app/sitemap";
import { GUIDE_SLUGS, GUIDES_LAST_MODIFIED } from "@/lib/guide-content";
import { QR_TYPE_SLUGS } from "@/lib/qr-type-content";
import { CONTENT_LAST_MODIFIED } from "@/lib/seo";

const STATIC_PATHS = [
  "/",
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

    expect(paths).toHaveLength(22);
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths.sort()).toEqual(expectedPaths.sort());
  });

  it("keeps guide dates separate from the updated public copy", () => {
    for (const { url, lastModified } of sitemap()) {
      const path = new URL(url).pathname;
      const expectedDate = path === "/guides" || path.startsWith("/guides/")
        ? GUIDES_LAST_MODIFIED
        : CONTENT_LAST_MODIFIED;

      expect(new Date(lastModified as string | Date).toISOString()).toBe(
        expectedDate.toISOString(),
      );
    }
  });
});
