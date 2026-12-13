import { describe, expect, it } from "vitest";
import { getQRCodeSignInHref, getSignInHref } from "@/lib/sign-in";

describe("getSignInHref", () => {
  it("returns to the given page after the sign-in", () => {
    expect(getSignInHref("/dashboard")).toBe("/sign-in?redirect_url=%2Fdashboard");
    expect(getSignInHref("/dashboard/qr-codes")).toBe(
      "/sign-in?redirect_url=%2Fdashboard%2Fqr-codes",
    );
    expect(getSignInHref("/#generator")).toBe("/sign-in?redirect_url=%2F%23generator");
    expect(getSignInHref("/dashboard?tab=scans#top")).toBe(
      "/sign-in?redirect_url=%2Fdashboard%3Ftab%3Dscans%23top",
    );
  });

  it("returns to the home page for a path that is not on this site", () => {
    for (const path of [
      "",
      "dashboard",
      "//example.com",
      "/\\example.com",
      "/\t/example.com",
      "/\n/example.com",
      "https://example.com/",
    ]) {
      expect(getSignInHref(path)).toBe("/sign-in?redirect_url=%2F");
    }
  });
});

describe("getQRCodeSignInHref", () => {
  it("returns to the page of the QR code", () => {
    expect(getQRCodeSignInHref("cmabc123")).toBe(
      "/sign-in?redirect_url=%2Fdashboard%2Fqr-codes%2Fcmabc123",
    );
  });

  it("keeps an unusual id inside its own path segment", () => {
    expect(getQRCodeSignInHref("a/../../x?y#z")).toBe(
      `/sign-in?redirect_url=${encodeURIComponent("/dashboard/qr-codes/a%2F..%2F..%2Fx%3Fy%23z")}`,
    );
  });
});
