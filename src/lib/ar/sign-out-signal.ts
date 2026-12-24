import { clearDraft, type DraftStorage } from "./draft";

const CHANNEL = "qr-anvil:ar-sign-out";

/** The next person at this device must not get the work of this user, in this
 * tab and in the other tabs. */
export function forgetWorkEverywhere(storage: DraftStorage | null) {
  if (storage) clearDraft(storage);
  tellSignOut();
}

/**
 * Tells the other tabs that the user signs out. Clerk tells them only that
 * nobody is signed in now, and an ended session gives the same message. After
 * an ended session a tab keeps the work for the same user; after a sign-out it
 * must not.
 */
function tellSignOut() {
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
