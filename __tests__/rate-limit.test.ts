import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TRACKED_CODES_PER_HOUR } from "@/lib/constants";

const mocks = vi.hoisted(() => ({ options: vi.fn(), limit: vi.fn(), getRemaining: vi.fn() }));

vi.mock("@upstash/redis", () => ({ Redis: class {} }));
vi.mock("@upstash/ratelimit", () => ({
  Ratelimit: class {
    static slidingWindow = (tokens: number, window: string) => `${tokens} in ${window}`;
    limit = mocks.limit;
    getRemaining = mocks.getRemaining;
    constructor(options: object) {
      mocks.options(options);
    }
  },
}));

const load = () => import("@/lib/rate-limit");

describe("the limit of new Tracked codes", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example.com");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it("counts and shows the same limit", async () => {
    mocks.limit.mockResolvedValue({ success: false });
    mocks.getRemaining.mockResolvedValue({ remaining: 12 });
    const { checkReservationCreationRateLimit, getRemainingReservations } = await load();

    await expect(checkReservationCreationRateLimit("user-1")).resolves.toEqual({ success: false });
    await expect(getRemainingReservations("user-1")).resolves.toBe(12);
    expect(mocks.limit).toHaveBeenCalledExactlyOnceWith("user-1");
    expect(mocks.getRemaining).toHaveBeenCalledExactlyOnceWith("user-1");
    expect(mocks.options).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        limiter: `${TRACKED_CODES_PER_HOUR} in 1 h`,
        prefix: "qr-anvil:reservation-create",
        ephemeralCache: false,
      }),
    );
  });

  it("never shows less than 0, and null when there is no limit", async () => {
    mocks.getRemaining.mockResolvedValue({ remaining: -1 });
    await expect((await load()).getRemainingReservations("user-1")).resolves.toBe(0);

    vi.resetModules();
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    await expect((await load()).getRemainingReservations("user-1")).resolves.toBeNull();
  });
});
