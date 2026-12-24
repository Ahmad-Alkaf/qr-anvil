import type { Metadata } from "next";
import { Fraunces, Outfit } from "next/font/google";
import "./global-not-found.css";
import { SiteDocument } from "./(en)/site-document";
import { SITE_NAME } from "@/lib/constants";
import { metadata as siteMetadata } from "./(en)/layout-metadata";
import NotFound from "./(en)/not-found";

export { SITE_VIEWPORT as viewport } from "@/lib/site-metadata";

// Next.js includes this file in each route. A font with `preload` here would
// load on the Arabic pages too.
const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
  display: "swap",
  preload: false,
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  style: ["normal", "italic"],
  display: "swap",
  preload: false,
});

// This file has no parent layout, so it adds the site metadata by itself.
export const metadata: Metadata = {
  ...siteMetadata,
  title: `Page Not Found | ${SITE_NAME}`,
};

/** The 404 page of an address that no route matches. */
export default function GlobalNotFound() {
  return (
    <SiteDocument fontClassName={`${outfit.variable} ${fraunces.variable}`}>
      <NotFound />
    </SiteDocument>
  );
}
