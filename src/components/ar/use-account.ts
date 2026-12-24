import { useAuth } from "@clerk/nextjs";
import { useEffect, useState } from "react";
import { getAccount, type Account } from "@/lib/ar/account";

/** After this time without an answer of Clerk (for example a blocked script),
 * the page shows the sign-in link and does not wait more. */
const MAX_WAIT_MS = 5000;

export function useAccount(): Account {
  const { isLoaded, userId } = useAuth();
  const [isLate, setIsLate] = useState(false);
  const [lastUserId, setLastUserId] = useState<string | null>(null);
  if (isLoaded && lastUserId !== (userId ?? null)) setLastUserId(userId ?? null);

  useEffect(() => {
    const timer = window.setTimeout(() => setIsLate(true), MAX_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, []);

  return getAccount({ isLoaded, userId }, lastUserId, isLate);
}
