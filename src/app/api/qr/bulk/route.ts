import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { SITE_URL } from "@/lib/constants";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getRemainingReservations } from "@/lib/rate-limit";

/** The newest codes are sufficient: a second try of a list comes soon. */
const MAX_CODES = 2000;

/**
 * What a signed-in user needs to know before a list becomes Tracked codes: how
 * many new codes the limit permits now, and which rows of the list are already
 * codes of the account. So a second try of the same list makes no code twice.
 */
export async function GET() {
  try {
    const { userId: clerkId } = await auth();
    if (!clerkId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { success } = await checkRateLimit(`bulk:${clerkId}`);
    if (!success) {
      return NextResponse.json(
        { error: "Too many requests. Please try again later." },
        { status: 429 }
      );
    }

    const [remaining, user] = await Promise.all([
      getRemainingReservations(clerkId),
      getCurrentUser(),
    ]);
    // Without a user in the database, the account has no code.
    const codes = user
      ? await prisma.qRCode.findMany({
          where: {
            userId: user.id,
            type: "URL",
            isDirect: false,
            shortCode: { not: null },
            destinationUrl: { not: null },
          },
          select: { name: true, destinationUrl: true, shortCode: true },
          orderBy: { createdAt: "desc" },
          take: MAX_CODES,
        })
      : [];

    return NextResponse.json(
      {
        remaining,
        codes: codes.map(({ name, destinationUrl, shortCode }) => ({
          name: name ?? "",
          destinationUrl,
          shortUrl: `${SITE_URL}/r/${shortCode}`,
        })),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("Tracked QR list error:", error);
    return NextResponse.json(
      { error: "Failed to load tracked QR codes" },
      { status: 500 }
    );
  }
}
