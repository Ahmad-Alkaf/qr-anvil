import { describe, expect, it } from "vitest";
import sitemap from "@/app/sitemap";
import { GUIDE_SLUGS } from "@/lib/guide-content";
import { QR_TYPE_SLUGS } from "@/lib/qr-type-content";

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

    expect(paths).toHaveLength(23);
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
});
