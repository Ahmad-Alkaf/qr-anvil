import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  ensureUser: vi.fn(),
  prisma: {
    trackedQRReservation: { updateMany: vi.fn(), create: vi.fn() },
    qRCode: { findUnique: vi.fn() },
  },
}));

vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("@/lib/auth", () => ({ ensureUser: mocks.ensureUser }));
vi.mock("@/lib/rate-limit", () => ({
  checkReservationCreationRateLimit: vi.fn(async () => ({ success: true })),
}));
vi.mock("@/lib/prisma", () => ({ prisma: mocks.prisma }));

import { POST } from "@/app/api/qr/reservations/route";

function request(body: string) {
  return new Request("http://localhost/api/qr/reservations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
}

describe("POST /api/qr/reservations", () => {
  let warn: MockInstance<typeof console.warn>;

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth.mockResolvedValue({ userId: "user_clerk_1" });
    mocks.ensureUser.mockResolvedValue({ id: "user-1", clerkId: "user_clerk_1" });
    warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    warn.mockRestore();
  });

  it("refuses an address with a space in the host and logs only the reason code", async () => {
    const response = await POST(
      request(JSON.stringify({ type: "URL", content: "https://my shop" }))
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "Tracked QR codes need a full http(s) URL",
      code: "INVALID_DESTINATION",
    });
    expect(mocks.prisma.trackedQRReservation.create).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(1);
    const line = String(warn.mock.calls[0][0]);
    expect(line).toBe(
      "Tracked QR reservation refused: action=create status=400 code=INVALID_DESTINATION"
    );
    expect(line).not.toContain("my shop");
    expect(line).not.toContain("user");
  });

  it("logs the reason code of each other 400 answer", async () => {
    expect((await POST(request("{not json"))).status).toBe(400);
    expect(
      (await POST(request(JSON.stringify({ type: "URL", content: "" })))).status
    ).toBe(400);
    mocks.ensureUser.mockResolvedValueOnce(null);
    expect(
      (
        await POST(
          request(JSON.stringify({ type: "URL", content: "https://example.com" }))
        )
      ).status
    ).toBe(400);

    expect(warn.mock.calls.map((call) => String(call[0]))).toEqual([
      "Tracked QR reservation refused: action=create status=400 code=INVALID_JSON",
      "Tracked QR reservation refused: action=create status=400 code=INVALID_INPUT",
      "Tracked QR reservation refused: action=create status=400 code=NO_EMAIL",
    ]);
  });

  it("reserves a full address and logs nothing", async () => {
    mocks.prisma.trackedQRReservation.updateMany.mockResolvedValue({ count: 0 });
    mocks.prisma.qRCode.findUnique.mockResolvedValue(null);
    mocks.prisma.trackedQRReservation.create.mockImplementation(
      async ({ data }: { data: { shortCode: string; expiresAt: Date } }) => ({
        id: "reservation-1",
        shortCode: data.shortCode,
        expiresAt: data.expiresAt,
      })
    );

    const response = await POST(
      request(JSON.stringify({ type: "URL", content: "https://example.com/shop" }))
    );

    expect(response.status).toBe(201);
    expect(mocks.prisma.trackedQRReservation.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          destinationUrl: "https://example.com/shop",
        }),
      })
    );
    expect(warn).not.toHaveBeenCalled();
  });
});
