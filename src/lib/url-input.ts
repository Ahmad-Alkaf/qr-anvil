export function addHttpsPrefix(value: string): string {
  if (!value || /^h/i.test(value)) return value;

  return `https://${value}`;
}

/** A domain name that can exist: each part starts and ends with a letter or a
 * digit, and the last part has letters only. */
export const VALID_DOMAIN = /^(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}$/;

/** What is missing in the address that the user typed, or null. */
export function getUrlWarning(val: string): "protocol" | "domain" | null {
  if (!val) return null;

  const hasProtocol = /^https?:\/\//i.test(val);

  // Extract hostname: strip protocol, then take part before /, ?, #, and remove port
  const hostname = val
    .replace(/^https?:\/\//i, "")
    .split(/[/?#]/)[0]
    .replace(/:\d+$/, "");

  if (!VALID_DOMAIN.test(hostname)) return "domain";
  if (!hasProtocol) return "protocol";
  return null;
}
