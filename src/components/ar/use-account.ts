import { useAuth } from "@clerk/nextjs";
import { useEffect, useState } from "react";

/** After this time without an answer of Clerk (for example a blocked script),
 * the page shows the sign-in link and does not wait more. */
const MAX_WAIT_MS = 5000;

export type Account = "unknown" | "signed-in" | "signed-out";

export function useAccount(): Account {
  const { isLoaded, isSignedIn } = useAuth();
  const [isLate, setIsLate] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setIsLate(true), MAX_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, []);

  if (isLoaded) return isSignedIn ? "signed-in" : "signed-out";
  return isLate ? "signed-out" : "unknown";
}
