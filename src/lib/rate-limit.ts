import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { TRACKED_CODES_PER_HOUR } from "@/lib/constants";

let ratelimit: Ratelimit | null = null;
let reservationCreationRatelimit: Ratelimit | null = null;
let reservationMutationRatelimit: Ratelimit | null = null;

function getRatelimit() {
  if (ratelimit) return ratelimit;

  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token) return null;

  ratelimit = new Ratelimit({
    redis: new Redis({ url, token }),
    limiter: Ratelimit.slidingWindow(20, "60 s"),
    analytics: true,
    prefix: "qr-anvil",
  });

  return ratelimit;
}

export async function checkRateLimit(identifier: string): Promise<{ success: boolean }> {
  const rl = getRatelimit();
  if (!rl) return { success: true };

  const result = await rl.limit(identifier);
  return { success: result.success };
}

function createRatelimit(
  limit: number,
  window: "1 m" | "1 h",
  prefix: string,
  options?: Pick<ConstructorParameters<typeof Ratelimit>[0], "ephemeralCache">
): Ratelimit | null {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;

  return new Ratelimit({
    redis: new Redis({ url, token }),
    limiter: Ratelimit.slidingWindow(limit, window),
    analytics: true,
    prefix,
    ...options,
  });
}

/** Limit permanent short-code claims more strictly than normal API traffic. */
function getReservationCreationRatelimit() {
  reservationCreationRatelimit ??= createRatelimit(
    TRACKED_CODES_PER_HOUR,
    "1 h",
    "qr-anvil:reservation-create",
    // After a refused request, the local cache refuses until the hour ends,
    // also when the sliding window permits a request again. The number that
    // `getRemainingReservations` gives would then be wrong.
    { ephemeralCache: false }
  );
  return reservationCreationRatelimit;
}

export async function checkReservationCreationRateLimit(
  userId: string
): Promise<{ success: boolean }> {
  const rl = getReservationCreationRatelimit();
  if (!rl) return { success: true };
  const result = await rl.limit(userId);
  return { success: result.success };
}

/** The reservations that this user can create now. It uses none of them. Null
 * when no limit is configured. */
export async function getRemainingReservations(userId: string): Promise<number | null> {
  const rl = getReservationCreationRatelimit();
  if (!rl) return null;
  const { remaining } = await rl.getRemaining(userId);
  return Math.max(0, remaining);
}

/** Allow normal keepalive and activation traffic, but stop request floods. */
export async function checkReservationMutationRateLimit(
  userId: string
): Promise<{ success: boolean }> {
  reservationMutationRatelimit ??= createRatelimit(
    60,
    "1 m",
    "qr-anvil:reservation-mutate"
  );
  if (!reservationMutationRatelimit) return { success: true };
  const result = await reservationMutationRatelimit.limit(userId);
  return { success: result.success };
}
