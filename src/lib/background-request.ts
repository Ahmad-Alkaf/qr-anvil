/**
 * Requests that must still reach the server when the page starts a file
 * download.
 *
 * Safari and the other browsers on iOS cancel the open requests of a page
 * when a download starts. A `keepalive` request continues after that. The
 * Fetch standard limits the bodies of all open keepalive requests of a page to
 * 64 KiB together, so a larger body (for example a design with a large logo)
 * goes as a normal request, and the caller waits for it before the download.
 */

/**
 * The largest body that is sent with keepalive. Two such bodies and some
 * small counter requests stay below the 64 KiB limit together.
 */
export const KEEPALIVE_MAX_BODY_BYTES = 30 * 1024;

export interface BackgroundPost {
  /** True when the request uses keepalive, so a download cannot cancel it. */
  keepalive: boolean;
  /** Settles when the request ends. It never rejects. */
  done: Promise<void>;
}

/** POST a JSON body. A failure is ignored: the caller does not need the answer. */
export function postInBackground(
  url: string,
  body: string,
  fetcher: typeof fetch = fetch
): BackgroundPost {
  const keepalive =
    new TextEncoder().encode(body).byteLength <= KEEPALIVE_MAX_BODY_BYTES;
  let done: Promise<void>;
  try {
    done = fetcher(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive,
    }).then(
      () => undefined,
      () => undefined
    );
  } catch {
    done = Promise.resolve();
  }
  return { keepalive, done };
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
