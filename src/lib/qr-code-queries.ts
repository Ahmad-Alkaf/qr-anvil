import { SITE_URL } from "@/lib/constants";
import { prisma } from "@/lib/prisma";
import { buildQRData, parseStyle } from "@/lib/qr";
import type { ErrorCorrection } from "@/lib/qr-export";

/** The saved codes of a signed-in user (Clerk ID), the newest first. */
export async function getUserQRCodes(clerkId: string) {
  return prisma.qRCode.findMany({
    where: { user: { clerkId } },
    orderBy: { createdAt: "desc" },
    // Without the logo: it can have 750 KB for each code.
    select: {
      id: true,
      type: true,
      name: true,
      content: true,
      isDirect: true,
      shortCode: true,
      destinationUrl: true,
      createdAt: true,
      _count: { select: { scans: true } },
    },
  });
}

export const RECENT_SCANS_LIMIT = 50;

const ERROR_CORRECTION_LEVELS: readonly string[] = ["L", "M", "Q", "H"];

/** One saved code with its scan data, or null when the user does not own it. */
export async function getUserQRCode(clerkId: string, id: string) {
  const qrCode = await prisma.qRCode.findFirst({
    where: { id, user: { clerkId } },
    include: {
      scans: {
        orderBy: { scannedAt: "desc" },
        take: RECENT_SCANS_LIMIT,
      },
      _count: { select: { scans: true } },
    },
  });
  if (!qrCode) return null;

  const [countries, devices, browsers] = await Promise.all([
    prisma.scan.groupBy({
      by: ["country"],
      where: { qrCodeId: qrCode.id },
      _count: { _all: true },
      orderBy: { _count: { country: "desc" } },
      take: 5,
    }),
    prisma.scan.groupBy({
      by: ["device"],
      where: { qrCodeId: qrCode.id },
      _count: { _all: true },
      orderBy: { _count: { device: "desc" } },
    }),
    prisma.scan.groupBy({
      by: ["browser"],
      where: { qrCodeId: qrCode.id },
      _count: { _all: true },
      orderBy: { _count: { browser: "desc" } },
      take: 5,
    }),
  ]);

  return {
    qrCode,
    countries,
    devices,
    browsers,
    totalScans: qrCode._count.scans,
    style: parseStyle(qrCode.style),
    qrData: qrCode.isDirect
      ? buildQRData(qrCode.type, qrCode.content)
      : `${SITE_URL}/r/${qrCode.shortCode}`,
    errorCorrection: (ERROR_CORRECTION_LEVELS.includes(qrCode.errorCorrection)
      ? qrCode.errorCorrection
      : "M") as ErrorCorrection,
  };
}
