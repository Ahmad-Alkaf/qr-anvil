/**
 * The sign-in page with a return path. Clerk sends the visitor to
 * `redirect_url` after the sign-in (and keeps it on the "Sign up" link).
 * Without it the visitor lands on "/" and must find the page again.
 *
 * Only a path on this site is kept, else "/". "//host" and "/\\host" would be
 * another site (browsers read a backslash as a slash).
 */
export function getSignInHref(returnPath: string) {
  const path = /^\/(?![/\\])/.test(returnPath) ? returnPath : "/";
  return `/sign-in?redirect_url=${encodeURIComponent(path)}`;
}

/** The sign-in page that returns to one QR code of the dashboard. */
export function getQRCodeSignInHref(id: string) {
  return getSignInHref(`/dashboard/qr-codes/${encodeURIComponent(id)}`);
}
