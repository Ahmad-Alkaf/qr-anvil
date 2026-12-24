import type { UserId } from "./draft";

export type AccountState = "unknown" | "signed-in" | "signed-out";

export interface Account {
  state: AccountState;
  userId: UserId;
  /** The user signs out on this page. */
  isSigningOut: boolean;
}

/** The part of `useAuth` of Clerk that the Arabic pages use. */
interface ClerkAnswer {
  isLoaded: boolean;
  userId: UserId;
}

/**
 * Reads the answer of Clerk. `lastUserId` is the user of the last full answer.
 *
 * At a sign-out, Clerk is "not loaded" again until its request and the way to
 * the next page end, and only then nobody is signed in. A session that ends,
 * or a sign-out in another tab, goes directly from the user to nobody.
 */
export function getAccount(
  { isLoaded, userId }: ClerkAnswer,
  lastUserId: string | null,
  isLate: boolean,
): Account {
  if (isLoaded) {
    return {
      state: userId ? "signed-in" : "signed-out",
      userId: userId ?? null,
      isSigningOut: false,
    };
  }
  return {
    state: isLate ? "signed-out" : "unknown",
    userId: undefined,
    isSigningOut: lastUserId !== null,
  };
}

/** The time that one person uses the page. */
export interface Visit {
  userId: UserId;
  number: number;
}

/**
 * The visit gets another number when a signed-in user signs out or changes, or
 * when the session ends. A sign-in continues the visit. While Clerk does not
 * answer, nothing changes.
 */
export function getNextVisit(visit: Visit, userId: UserId): Visit {
  if (userId === undefined || userId === visit.userId) return visit;
  return { userId, number: visit.userId ? visit.number + 1 : visit.number };
}
