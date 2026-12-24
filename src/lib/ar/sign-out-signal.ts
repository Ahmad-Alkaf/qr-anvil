const CHANNEL = "qr-anvil:ar-sign-out";

/**
 * Tells the other tabs that the user signs out. Clerk tells them only that
 * nobody is signed in now, and an ended session gives the same message. After
 * an ended session a tab keeps the work for the same user; after a sign-out it
 * must not.
 */
export function tellSignOut() {
  if (typeof BroadcastChannel === "undefined") return;
  const channel = new BroadcastChannel(CHANNEL);
  channel.postMessage(null);
  channel.close();
}

/** Calls the listener at a sign-out in another tab. Returns the function that
 * stops it. */
export function onSignOutElsewhere(listener: () => void): () => void {
  if (typeof BroadcastChannel === "undefined") return () => {};
  const channel = new BroadcastChannel(CHANNEL);
  channel.onmessage = listener;
  return () => channel.close();
}
