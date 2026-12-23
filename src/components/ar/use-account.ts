import { useAuth } from "@clerk/nextjs";
import { useEffect, useState } from "react";
import type { UserId } from "@/lib/ar/draft";

/** After this time without an answer of Clerk (for example a blocked script),
 * the page shows the sign-in link and does not wait more. */
const MAX_WAIT_MS = 5000;

export type AccountState = "unknown" | "signed-in" | "signed-out";

export interface Account {
  state: AccountState;
  userId: UserId;
}

export function useAccount(): Account {
  const { isLoaded, isSignedIn, userId } = useAuth();
  const [isLate, setIsLate] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setIsLate(true), MAX_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, []);

  if (isLoaded) {
    return { state: isSignedIn ? "signed-in" : "signed-out", userId: userId ?? null };
  }
  return { state: isLate ? "signed-out" : "unknown", userId: undefined };
}
