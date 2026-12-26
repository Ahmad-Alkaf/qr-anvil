/** The longest work without a break, in ms: the page then reacts to each tap. */
const MAX_WORK_MS = 40;

type Scheduler = { yield?: () => Promise<void> };

/** Call the function after each part of a long work. It lets the browser react
 * to the user and draw, but only when the last break is some time ago. */
export function createPacer(): () => Promise<void> {
  let lastBreak = performance.now();
  return async () => {
    if (performance.now() - lastBreak < MAX_WORK_MS) return;
    const { scheduler } = globalThis as { scheduler?: Scheduler };
    // Safari does not have it.
    await (scheduler?.yield ? scheduler.yield() : new Promise((done) => setTimeout(done, 0)));
    lastBreak = performance.now();
  };
}
