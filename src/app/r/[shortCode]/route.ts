import { NextResponse, after } from "next/server";
import { prisma } from "@/lib/prisma";
import { anonymizeIp, getClientIp, getGeo } from "@/lib/request";
import { getPageLanguage } from "@/lib/accept-language";
import { getReservedRedirect } from "@/lib/tracked-reservation";
import { getNotFoundHtml } from "./not-found-page";

export const dynamic = "force-dynamic";

function notFoundPage(req: Request): NextResponse {
  const language = getPageLanguage(req.headers.get("accept-language"));
  return new NextResponse(getNotFoundHtml(language), {
    status: 404,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ shortCode: string }> }
) {
  const { shortCode } = await params;

  let qr = await prisma.qRCode.findUnique({
    where: { shortCode },
    select: { id: true, destinationUrl: true },
  });

  if (!qr) {
    const reservedDestination = await getReservedRedirect(shortCode);
    if (reservedDestination) {
      // Draft scans prove that the reserved QR works, but they are not analytics.
      return redirectResponse(reservedDestination);
    }

    // Activation can finish between the first active lookup and the reservation
    // lookup. Check once more so that scan does not see a temporary 404.
    qr = await prisma.qRCode.findUnique({
      where: { shortCode },
      select: { id: true, destinationUrl: true },
    });
  }

  // Only allow http(s) redirects to prevent open redirects to javascript:, data:, etc.
  const dest = qr?.destinationUrl;
  if (!qr || !dest || !/^https?:\/\//i.test(dest)) return notFoundPage(req);

  // Log the scan after the response is sent so the redirect is not delayed.
  const headers = new Headers(req.headers);
  after(() => logScan(qr.id, headers).catch(console.error));

  return redirectResponse(dest);
}

function redirectResponse(destination: string): NextResponse {
  return NextResponse.redirect(destination, {
    status: 302,
    // Short links are private redirects. Keep them and their destinations out
    // of search results under our domain.
    headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" },
  });
}

async function logScan(qrCodeId: string, headers: Headers) {
  const ip = anonymizeIp(getClientIp(headers));
  const userAgent = headers.get("user-agent") || "";
  const referer = headers.get("referer") || null;
  const { country, city } = getGeo(headers);

  const device = /Mobile|Android|iPhone|iPad/i.test(userAgent)
    ? "Mobile"
    : "Desktop";
  const os = parseOS(userAgent);
  const browser = parseBrowser(userAgent);

  await prisma.scan.create({
    data: {
      qrCodeId,
      ip,
      country,
      city,
      device,
      os,
      browser,
      referer,
    },
  });
}

function parseOS(ua: string): string {
  if (/Windows/i.test(ua)) return "Windows";
  if (/iPhone|iPad|iPod/i.test(ua)) return "iOS";
  if (/Mac OS X|macOS/i.test(ua)) return "macOS";
  if (/Android/i.test(ua)) return "Android";
  if (/CrOS/i.test(ua)) return "ChromeOS";
  if (/Linux/i.test(ua)) return "Linux";
  return "Unknown";
}

function parseBrowser(ua: string): string {
  if (/SamsungBrowser\//i.test(ua)) return "Samsung Internet";
  if (/UCBrowser\//i.test(ua) || /UCWEB/i.test(ua)) return "UC Browser";
  if (/OPR\//i.test(ua) || /Opera/i.test(ua)) return "Opera";
  if (/Vivaldi\//i.test(ua)) return "Vivaldi";
  if (/YaBrowser\//i.test(ua)) return "Yandex";
  if (/Brave/i.test(ua)) return "Brave";
  if (/Edg(e|A|iOS)?\//i.test(ua)) return "Edge";
  if (/Firefox\//i.test(ua) || /FxiOS\//i.test(ua)) return "Firefox";
  if (/CriOS\//i.test(ua)) return "Chrome";
  if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) return "Chrome";
  if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) return "Safari";
  return "Unknown";
}
