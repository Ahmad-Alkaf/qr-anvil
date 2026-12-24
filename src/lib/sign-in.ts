/** Only for the origin check below; never shown or requested. */
const CHECK_ORIGIN = "https://qr-anvil.invalid";

/**
 * The sign-in page with a return path. Clerk sends the visitor to
 * `redirect_url` after the sign-in (and keeps it on the "Sign up" link).
 * Without it the visitor lands on "/" and must find the page again.
 *
 * Only a path on this site is kept, else "/". The URL parser reads the path
 * as a browser does, so "//host", "/\\host", and a path with a tab or a line
 * break (browsers remove them) cannot point to another site.
 */
export function getSignInHref(returnPath: string, signInPath = "/sign-in") {
  let path = "/";
  if (returnPath.startsWith("/")) {
    try {
      const url = new URL(returnPath, CHECK_ORIGIN);
      if (url.origin === CHECK_ORIGIN) path = `${url.pathname}${url.search}${url.hash}`;
    } catch {
      // Not a valid path: return to the home page.
    }
  }
  return `${signInPath}?redirect_url=${encodeURIComponent(path)}`;
}

/** The sign-in page that returns to one QR code of the dashboard. */
export function getQRCodeSignInHref(id: string) {
  return getSignInHref(`/dashboard/qr-codes/${encodeURIComponent(id)}`);
}
