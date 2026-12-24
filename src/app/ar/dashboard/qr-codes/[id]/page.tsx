import { auth } from "@clerk/nextjs/server";
import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArabicCodeEditor } from "@/components/ar/dashboard/code-editor";
import { KindBadge } from "@/components/ar/dashboard/kind-badge";
import { LocalDate } from "@/components/ar/dashboard/local-time";
import { ScanReport } from "@/components/ar/dashboard/scan-report";
import { linkClass } from "@/components/ar/styles";
import { getPresentType } from "@/lib/ar/destination";
import { formatNumber, getDefaultCodeName, getTypeName } from "@/lib/ar/format";
import { AR_CODES_PATH, AR_GENERATOR_PATH, AR_SIGN_IN_PATH } from "@/lib/ar/paths";
import { getUserQRCode } from "@/lib/qr-code-queries";
import { getSignInHref } from "@/lib/sign-in";

export const metadata: Metadata = { title: "تفاصيل الباركود" };

export default async function ArabicCodePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { userId } = await auth();
  if (!userId) {
    redirect(getSignInHref(`${AR_CODES_PATH}/${encodeURIComponent(id)}`, AR_SIGN_IN_PATH));
  }

  const details = await getUserQRCode(userId, id);
  if (!details) notFound();
  const { qrCode, totalScans } = details;
  const type = getPresentType(qrCode);

  return (
    <>
      <Link
        href={AR_CODES_PATH}
        className="inline-flex min-h-11 items-center gap-1.5 text-sm text-gray-300 hover:text-white"
      >
        <ArrowRight aria-hidden="true" className="h-4 w-4" />
        باركوداتي
      </Link>

      <h1 dir="auto" className="mt-2 truncate text-right text-2xl font-bold text-white">
        {qrCode.name || getDefaultCodeName(type)}
      </h1>
      <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-gray-300">
        <KindBadge isEditable={!qrCode.isDirect} />
        <span>{getTypeName(type)}</span>
        <LocalDate value={qrCode.createdAt.toISOString()} />
        {!qrCode.isDirect && (
          <span>
            الرابط القصير:{" "}
            <bdi className="text-primary">{details.qrData.replace(/^https?:\/\//, "")}</bdi>
          </span>
        )}
      </p>

      <ArabicCodeEditor
        id={qrCode.id}
        type={qrCode.type}
        qrData={details.qrData}
        isDirect={qrCode.isDirect}
        name={qrCode.name}
        destinationUrl={qrCode.destinationUrl}
        fgColor={qrCode.foregroundColor}
        bgColor={qrCode.backgroundColor}
        errorCorrection={details.errorCorrection}
        style={details.style}
        logoImage={qrCode.logoUrl}
      />

      <section aria-labelledby="scans-heading" className="mt-8">
        <h2 id="scans-heading" className="text-xl font-bold text-white">
          {qrCode.isDirect ? "المسحات" : `عدد المسحات: ${formatNumber(totalScans)}`}
        </h2>
        {qrCode.isDirect ? (
          <p className="mt-3 text-base leading-7 text-gray-300">
            هذا باركود عادي يفتح محتواه مباشرة، فلا يمكن حساب مسحاته ولا تغيير رابطه. إن أردت
            ذلك فأنشئ{" "}
            <Link href={AR_GENERATOR_PATH} className={linkClass}>
              باركودًا قابلًا للتعديل
            </Link>
            .
          </p>
        ) : totalScans === 0 ? (
          <p className="mt-3 text-base leading-7 text-gray-300">
            عندما يمسح أحد الباركود، سترى هنا الدولة والمدينة ونوع الجهاز والوقت.
          </p>
        ) : (
          <ScanReport
            total={totalScans}
            countries={details.countries}
            devices={details.devices}
            browsers={details.browsers}
            recent={qrCode.scans}
          />
        )}
      </section>
    </>
  );
}
