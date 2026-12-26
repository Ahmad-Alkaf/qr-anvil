/** The longest work without a break, in ms: the page then reacts to each tap. */
const MAX_WORK_MS = 40;

/** Call the function after each part of a long work. It lets the browser react
 * to the user and draw, but only when the last break is some time ago. It
 * throws when the user stops the work. */
export function createPacer(signal?: AbortSignal): () => Promise<void> {
  let lastBreak = performance.now();
  return async () => {
    signal?.throwIfAborted();
    if (performance.now() - lastBreak < MAX_WORK_MS) return;
    await takeTurn();
    signal?.throwIfAborted();
    lastBreak = performance.now();
  };
}

/**
 * Goes behind the work that waits, for example a new number that React shows.
 * `scheduler.yield()` goes before that work, so the number would not change.
 * Browsers make each timer of a hidden tab wait one second, but not a message.
 */
function takeTurn(): Promise<void> {
  return new Promise((done) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      done();
    };
    port2.postMessage(null);
  });
}
