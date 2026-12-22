import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  prisma: {
    user: { findUnique: vi.fn() },
    qRCode: { findUnique: vi.fn(), update: vi.fn() },
  },
}));

vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("@/lib/prisma", () => ({ prisma: mocks.prisma }));

import { PATCH } from "@/app/api/qr/[id]/route";

function patch(body: unknown) {
  return PATCH(
    new Request("http://localhost/api/qr/qr-1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: "qr-1" }) }
  );
}

/** The data of the only update that the route sent to the database. */
function updatedData() {
  expect(mocks.prisma.qRCode.update).toHaveBeenCalledTimes(1);
  return mocks.prisma.qRCode.update.mock.lastCall?.[0].data;
}

describe("PATCH /api/qr/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth.mockResolvedValue({ userId: "user_clerk_1" });
    mocks.prisma.user.findUnique.mockResolvedValue({ id: "user-1" });
    mocks.prisma.qRCode.findUnique.mockResolvedValue({
      id: "qr-1",
      userId: "user-1",
      isDirect: false,
      name: "Menu",
      destinationUrl: "https://example.com/old",
      style: null,
    });
    mocks.prisma.qRCode.update.mockResolvedValue({});
  });

  // An old value in the update can undo a change that another request made
  // after this request read the code.
  it("does not write the destination when only the name changes", async () => {
    expect((await patch({ name: "Lunch" }))?.status).toBe(200);

    const data = updatedData();
    expect(data.name).toBe("Lunch");
    expect(data.destinationUrl).toBeUndefined();
  });

  it("does not write the name when only the destination changes", async () => {
    const destinationUrl = "https://example.com/new";
    expect((await patch({ destinationUrl }))?.status).toBe(200);

    const data = updatedData();
    expect(data.destinationUrl).toBe(destinationUrl);
    expect(data.name).toBeUndefined();
  });

  it("removes the name when the body has an empty one", async () => {
    expect((await patch({ name: " " }))?.status).toBe(200);

    const data = updatedData();
    expect(data.name).toBeNull();
  });
});
