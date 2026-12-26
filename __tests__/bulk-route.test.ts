import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  getCurrentUser: vi.fn(),
  ensureUser: vi.fn(),
  checkRateLimit: vi.fn(),
  getRemainingReservations: vi.fn(),
  findMany: vi.fn(),
  activateTrackedQRCode: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("@/lib/auth", () => ({
  getCurrentUser: mocks.getCurrentUser,
  ensureUser: mocks.ensureUser,
}));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: mocks.checkRateLimit,
  getRemainingReservations: mocks.getRemainingReservations,
  checkReservationMutationRateLimit: async () => ({ success: true }),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { qRCode: { findMany: mocks.findMany } } }));
vi.mock("@/lib/tracked-reservation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/tracked-reservation")>()),
  activateTrackedQRCode: mocks.activateTrackedQRCode,
}));

import { GET } from "@/app/api/qr/bulk/route";
import { POST } from "@/app/api/qr/reservations/[id]/activate/route";
import { SITE_URL } from "@/lib/constants";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.auth.mockResolvedValue({ userId: "clerk-1" });
  mocks.getCurrentUser.mockResolvedValue({ id: "user-1" });
  mocks.ensureUser.mockResolvedValue({ id: "user-1" });
  mocks.checkRateLimit.mockResolvedValue({ success: true });
  mocks.getRemainingReservations.mockResolvedValue(30);
  mocks.findMany.mockResolvedValue([]);
});

describe("GET /api/qr/bulk", () => {
  it("needs a signed-in user", async () => {
    mocks.auth.mockResolvedValue({ userId: null });
    expect((await GET()).status).toBe(401);
    expect(mocks.getRemainingReservations).not.toHaveBeenCalled();
    expect(mocks.findMany).not.toHaveBeenCalled();
  });

  it("gives the limit and only the Tracked links of this user", async () => {
    mocks.getRemainingReservations.mockResolvedValue(7);
    mocks.findMany.mockResolvedValue([
      { name: null, destinationUrl: "https://example.com", shortCode: "abc" },
    ]);
    const response = await GET();
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({
      remaining: 7,
      codes: [{ name: "", destinationUrl: "https://example.com", shortUrl: `${SITE_URL}/r/abc` }],
    });
    expect(mocks.findMany.mock.calls[0][0].where).toMatchObject({
      userId: "user-1",
      isDirect: false,
      type: "URL",
    });
    // The page takes the oldest of two equal codes, so the last one must stay
    // when the newest ones are more than the limit of the answer.
    expect(mocks.findMany.mock.calls[0][0].orderBy).toEqual({ createdAt: "desc" });
  });

  it("works for a new account and without a limit", async () => {
    mocks.getCurrentUser.mockResolvedValue(null);
    mocks.getRemainingReservations.mockResolvedValue(null);
    expect(await (await GET()).json()).toEqual({ remaining: null, codes: [] });
    expect(mocks.findMany).not.toHaveBeenCalled();
  });

  it("answers 429 and 500", async () => {
    mocks.checkRateLimit.mockResolvedValue({ success: false });
    expect((await GET()).status).toBe(429);
    mocks.checkRateLimit.mockRejectedValue(new Error("no connection"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await GET()).status).toBe(500);
    log.mockRestore();
  });
});

describe("the name of a new Tracked code", () => {
  const activate = (body: object) =>
    POST(
      new Request("http://localhost/api/qr/reservations/res-1/activate", {
        method: "POST",
        body: JSON.stringify({ type: "URL", content: "https://example.com", isDirect: false, ...body }),
      }),
      { params: Promise.resolve({ id: "res-1" }) },
    );

  beforeEach(() => mocks.activateTrackedQRCode.mockResolvedValue({ id: "qr-1" }));

  it("is optional, and has the limits of the other name field", async () => {
    expect((await activate({})).status).toBe(201);
    expect(mocks.activateTrackedQRCode.mock.calls[0][2].name).toBeUndefined();
    expect((await activate({ name: "  Table 1 " })).status).toBe(201);
    expect(mocks.activateTrackedQRCode.mock.calls[1][2].name).toBe("Table 1");
    const log = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect((await activate({ name: "x".repeat(256) })).status).toBe(400);
    expect((await activate({ name: 5 })).status).toBe(400);
    expect((await activate({ name: "Table\u0000 1" })).status).toBe(400);
    expect((await activate({ name: "Table\u0007 1" })).status).toBe(400);
    log.mockRestore();
  });
});
