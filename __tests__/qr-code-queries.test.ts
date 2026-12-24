import { beforeEach, describe, expect, it, vi } from "vitest";

interface Row {
  id: string;
  user: { clerkId: string };
  [field: string]: unknown;
}

type Condition = { [field: string]: Condition | string };

/** The rows that a Prisma `where` with plain values selects. */
function select(rows: Row[], where: Condition = {}): Row[] {
  const matches = (value: unknown, condition: Condition | string): boolean =>
    typeof condition === "string"
      ? value === condition
      : Object.entries(condition).every(([field, inner]) =>
          matches((value as Record<string, unknown>)[field], inner),
        );
  return rows.filter((row) => matches(row, where));
}

const { rows, prisma } = vi.hoisted(() => ({
  rows: [] as Row[],
  prisma: {
    qRCode: { findMany: vi.fn(), findFirst: vi.fn() },
    scan: { groupBy: vi.fn() },
  },
}));
vi.mock("@/lib/prisma", () => ({ prisma }));

import { getUserQRCode, getUserQRCodes } from "@/lib/qr-code-queries";

const code = (id: string, clerkId: string): Row => ({
  id,
  user: { clerkId },
  type: "URL",
  content: `https://example.com/${id}`,
  isDirect: false,
  shortCode: `short-${id}`,
  style: null,
  errorCorrection: "M",
  _count: { scans: 0 },
});

describe("the saved codes of a user", () => {
  beforeEach(() => {
    rows.splice(0, rows.length, code("mine", "user-1"), code("theirs", "user-2"));
    prisma.qRCode.findMany.mockImplementation(async ({ where }) => select(rows, where));
    prisma.qRCode.findFirst.mockImplementation(async ({ where }) => select(rows, where)[0]);
    prisma.scan.groupBy.mockResolvedValue([]);
  });

  it("lists only the codes of the user", async () => {
    expect((await getUserQRCodes("user-1")).map(({ id }) => id)).toEqual(["mine"]);
    expect((await getUserQRCodes("user-2")).map(({ id }) => id)).toEqual(["theirs"]);
    expect(await getUserQRCodes("user-3")).toEqual([]);
  });

  it("gives a code only to its owner", async () => {
    expect((await getUserQRCode("user-1", "mine"))?.qrCode.id).toBe("mine");
    expect(await getUserQRCode("user-1", "theirs")).toBeNull();
    expect(await getUserQRCode("user-1", "none")).toBeNull();
    // No scan data of a code that the user does not own.
    expect(prisma.scan.groupBy).toHaveBeenCalledTimes(3);
  });
});
