/**
 * Requests that must still reach the server when the page starts a file
 * download.
 *
 * Safari and the other browsers on iOS cancel the open requests of a page
 * when a download starts. A `keepalive` request continues after that. The
 * Fetch standard limits the bodies of all open keepalive requests of a page to
 * 64 KiB together, and the browser refuses a keepalive request above that
 * limit. So this module counts the keepalive bytes that it has in flight, and
 * a body that does not fit goes as a normal request.
 */

/**
 * The keepalive bytes that this module keeps in flight at most. The rest of
 * the 64 KiB page limit stays free for other scripts of the page (for example
 * analytics beacons and the sign-in library).
 */
export const KEEPALIVE_BUDGET_BYTES = 48 * 1024;

let keepaliveBytesInFlight = 0;

export interface BackgroundPost {
  /** True when the request uses keepalive, so a download cannot cancel it. */
  keepalive: boolean;
  /** Settles when the request ends. It never rejects. */
  done: Promise<void>;
  /** True when the server accepted the request. It never rejects. */
  isAccepted: Promise<boolean>;
}

/**
 * POST a JSON body. A failure does not throw, and the request is not sent
 * again, because the server can already have it.
 */
export function postInBackground(
  url: string,
  body: string,
  fetcher: typeof fetch = fetch
): BackgroundPost {
  const size = new TextEncoder().encode(body).byteLength;
  const keepalive = keepaliveBytesInFlight + size <= KEEPALIVE_BUDGET_BYTES;
  if (keepalive) keepaliveBytesInFlight += size;
  const end = (accepted: boolean) => {
    if (keepalive) keepaliveBytesInFlight -= size;
    return accepted;
  };

  let isAccepted: Promise<boolean>;
  try {
    isAccepted = fetcher(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive,
    }).then(
      // The browser frees the keepalive bytes only after the response body
      // is read, so the counter does the same. The answers are small.
      (response) => {
        const endResponse = () => end(response.ok);
        return response.arrayBuffer().then(endResponse, endResponse);
      },
      () => end(false)
    );
  } catch {
    isAccepted = Promise.resolve(end(false));
  }
  return { keepalive, done: isAccepted.then(() => undefined), isAccepted };
}

/**
 * True in WebKit browsers (Safari, and each browser on iOS). They cancel the
 * open requests of a page when a download starts, so a request without
 * keepalive must end before the download. Other browsers complete it.
 */
export function downloadCancelsRequests(
  nav: Pick<Navigator, "vendor"> | undefined = globalThis.navigator
): boolean {
  return nav?.vendor === "Apple Computer, Inc.";
}

/** Wait until the promise settles, but not longer than `ms` milliseconds. */
export function waitAtMost(promise: Promise<unknown>, ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    const finish = () => {
      clearTimeout(timer);
      resolve();
    };
    promise.then(finish, finish);
  });
}
