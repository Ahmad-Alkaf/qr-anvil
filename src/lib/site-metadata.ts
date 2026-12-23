import type { Metadata, Viewport } from "next";
import { SITE_NAME, SITE_URL } from "@/lib/constants";

// Optional. Set NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION at build time to prove
// ownership in Google Search Console without a DNS record.
const googleVerification = process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION;

/** The metadata that does not depend on the language. Each root layout adds
 * its title, description, Open Graph data, and canonical address. */
export const SITE_METADATA: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: SITE_NAME,
  authors: [{ name: "KafLabs", url: "https://kaflabs.com" }],
  creator: "KafLabs",
  publisher: SITE_NAME,
  category: "technology",
  referrer: "strict-origin-when-cross-origin",
  formatDetection: {
    telephone: false,
    email: false,
    address: false,
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/logo/icon-96.png", sizes: "96x96", type: "image/png" },
      { url: "/logo/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/logo/icon-192.png", sizes: "192x192", type: "image/png" }],
    shortcut: "/favicon.ico",
  },
  appleWebApp: {
    capable: true,
    title: SITE_NAME,
    statusBarStyle: "black-translucent",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  ...(googleVerification ? { verification: { google: googleVerification } } : {}),
};

export const SITE_VIEWPORT: Viewport = {
  themeColor: "#C45B28",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
};
