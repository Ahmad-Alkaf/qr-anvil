"use client";

import {
  AlertCircle,
  CheckCircle2,
  Link as LinkIcon,
  Loader2,
  LogIn,
  MessageCircle,
  PencilLine,
  RotateCcw,
  Type,
  Wifi,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ApiError,
  countEditableCode,
  createEditableCode,
  getBackground,
  getVisualPayload,
  recordNormalCode,
  type EditableCode,
  type GeneratePayload,
  type Reservation,
} from "@/lib/ar/api";
import { EMPTY_WORK, type Design } from "@/lib/ar/draft";
import { getFormContent, type ArQRType, type ContentForm } from "@/lib/ar/form";
import { SAMPLE_SHORT_LINK } from "@/lib/ar/format";
import { toReadableAddress } from "@/lib/ar/link";
import { describeApiError, describeRenderError } from "@/lib/ar/messages";
import { AR_CODES_PATH, AR_GENERATOR_PATH, AR_SIGN_IN_PATH } from "@/lib/ar/paths";
import type { PreparedLogo } from "@/lib/logo-image";
import { buildQRData, getTrackableDestination, TRACKABLE_TYPES } from "@/lib/qr";
import { downloadBlob, renderQRBlob, type DownloadFormat } from "@/lib/qr-export";
import { getSignInHref } from "@/lib/sign-in";
import { cn } from "@/lib/utils";
import { linkClass, primaryButtonClass, secondaryButtonClass } from "../styles";
import { useAccount } from "../use-account";
import { ContentFields, getProblemFieldId } from "./content-fields";
import { DesignPanel } from "./design-panel";
import { Downloads } from "./downloads";
import { Preview } from "./preview";
import { RadioTiles, type RadioTile } from "./radio-tiles";
import { useDesignSaver } from "./use-design-saver";
import { useWork } from "./use-work";

const TYPE_TILES: readonly RadioTile<ArQRType>[] = [
  { value: "URL", label: "رابط", icon: LinkIcon },
  { value: "WIFI", label: "واي فاي", icon: Wifi },
  { value: "WHATSAPP", label: "واتساب", icon: MessageCircle },
  { value: "PLAIN_TEXT", label: "نص", icon: Type },
];

const MODE_TILES: readonly RadioTile<"normal" | "editable">[] = [
  {
    value: "normal",
    label: "باركود عادي",
    description: "يفتح الرابط مباشرة، وبدون حساب.",
    icon: Zap,
  },
  {
    value: "editable",
    label: "باركود قابل للتعديل",
    description: "غيّر الرابط بعد الطباعة وشاهد عدد المسحات، مجانًا وبدون إعلانات.",
    icon: PencilLine,
  },
];

interface CreatedCode extends EditableCode {
  destination: string;
  visual: ReturnType<typeof getVisualPayload>;
}

/** An error of the last action. The sign-in link shows for an ended session. */
interface ActionError {
  text: string;
  needsSignIn?: boolean;
}

export function ArabicGenerator() {
  const account = useAccount();
  const [code, setCode] = useState<CreatedCode | null>(null);
  const [work, changeWork] = useWork(code !== null);
  const [showProblem, setShowProblem] = useState(false);
  // The files of the uploaded logo. After a sign-in only the stored copy in
  // `work.logo` is there.
  const [logoFiles, setLogoFiles] = useState<PreparedLogo | null>(null);
  const [downloading, setDownloading] = useState<DownloadFormat | null>(null);
  const [isDownloaded, setIsDownloaded] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<ActionError | null>(null);
  const recordedCode = useRef<string | null>(null);
  const reservation = useRef<Reservation | null>(null);

  const { type, form, design, logo } = work;
  const content = getFormContent(type, form);
  const visual = getVisualPayload(design, logo);
  const designSaver = useDesignSaver(code, visual);
  const isEditable = work.isEditable;
  const isEmpty = JSON.stringify(work) === JSON.stringify(EMPTY_WORK);

  const changeForm = (changes: Partial<ContentForm>) => {
    changeWork({ form: { ...form, ...changes } });
    setShowProblem(false);
    setError(null);
    setIsDownloaded(false);
  };
  const changeDesign = (changes: Partial<Design>) => {
    changeWork({ design: { ...design, ...changes } });
    setError(null);
  };
  const changeLogo = (next: (PreparedLogo & { name: string }) | null) => {
    setLogoFiles(next);
    changeWork({
      logo: next && { name: next.name, image: next.stored },
      // The logo covers a part of the code, so it needs the highest level.
      design: { ...design, errorCorrection: next ? "H" : "M" },
    });
    setError(null);
  };
  const changeType = (next: ArQRType) => {
    changeWork({ type: next, isEditable: isEditable && TRACKABLE_TYPES.has(next) });
    setShowProblem(false);
    setError(null);
    setIsDownloaded(false);
  };
  const startAgain = () => {
    changeWork(code ? { form: EMPTY_WORK.form } : EMPTY_WORK);
    if (!code) setLogoFiles(null);
    setCode(null);
    setShowProblem(false);
    setError(null);
    setIsDownloaded(false);
    reservation.current = null;
    document.getElementById("generator")?.scrollIntoView({ block: "start" });
  };

  /** The request body, or null after it shows the user what is missing. */
  const getPayload = (isDirect: boolean): GeneratePayload | null => {
    if (content.status === "ok") {
      return { type, content: content.content, ...visual, isDirect };
    }
    setShowProblem(true);
    document.getElementById(getProblemFieldId(type, content))?.focus();
    return null;
  };

  const handleDownload = async (format: DownloadFormat) => {
    if (downloading) return;
    const payload = code ? null : getPayload(true);
    const data = payload ? buildQRData(payload.type, payload.content) : code?.shortLink;
    if (!data) return;
    setDownloading(format);
    setError(null);
    setIsDownloaded(false);
    try {
      const blob = await renderQRBlob({
        data,
        format,
        fgColor: design.foreground,
        bgColor: getBackground(design),
        errorCorrection: design.errorCorrection,
        dotType: design.dotType,
        cornerSquareType: design.cornerSquareType,
        cornerDotType: design.cornerDotType,
        logoImage: logoFiles?.master ?? logo?.image,
        logoSize: design.logoSize,
        logoMargin: design.logoMargin,
        logoOverscan: design.logoOverscan,
      });
      // Each code counts one time: another format is not a new code.
      const key = payload && JSON.stringify(payload);
      if (payload && recordedCode.current !== key) {
        recordedCode.current = key;
        await recordNormalCode(payload, account === "signed-in");
      }
      downloadBlob(blob, `qr-anvil-${type.toLowerCase()}.${format}`);
      setIsDownloaded(true);
    } catch (renderError) {
      setError({
        text: describeRenderError(renderError, {
          hasLogo: !!logo,
          level: design.errorCorrection,
          editable: true,
        }),
      });
    } finally {
      setDownloading(null);
    }
  };

  const handleCreate = async () => {
    if (isCreating) return;
    const payload = getPayload(false);
    if (!payload) return;
    setIsCreating(true);
    setError(null);
    try {
      const created = await createEditableCode(payload, reservation.current, (next) => {
        reservation.current = next;
      });
      setCode({
        ...created,
        destination: getTrackableDestination(type, payload.content) ?? "",
        visual,
      });
      countEditableCode(type);
    } catch (createError) {
      const status = createError instanceof ApiError ? createError.status : null;
      setError({ text: describeApiError(status), needsSignIn: status === 401 });
    } finally {
      setIsCreating(false);
    }
  };

  const normalData = content.status === "ok" ? buildQRData(type, content.content) : "";
  const isSample = isEditable && !code;
  const signInHref = getSignInHref(AR_GENERATOR_PATH, AR_SIGN_IN_PATH);

  return (
    <div
      id="generator"
      className="group/generator flex scroll-mt-20 flex-col gap-6 lg:grid lg:grid-cols-[1fr_16rem] lg:grid-rows-[auto_1fr] lg:gap-x-10"
    >
      <div className="space-y-5">
        {code ? (
          <CreatedSummary code={code} saver={designSaver} onStartAgain={startAgain} />
        ) : (
          <>
            <RadioTiles
              name="ar-type"
              legend="ماذا تريد أن تضع في الباركود؟"
              options={TYPE_TILES}
              value={type}
              onChange={changeType}
              className="grid-cols-2 sm:grid-cols-4"
            />
            <ContentFields
              key={type}
              type={type}
              form={form}
              content={content}
              showProblem={showProblem}
              onChange={changeForm}
              onLeave={() => setShowProblem(content.status === "invalid")}
            />
            {TRACKABLE_TYPES.has(type) && (
              <RadioTiles
                name="ar-mode"
                legend="نوع الباركود"
                options={MODE_TILES}
                value={isEditable ? "editable" : "normal"}
                onChange={(mode) => {
                  changeWork({ isEditable: mode === "editable" });
                  setError(null);
                }}
                className="sm:grid-cols-2"
              />
            )}
          </>
        )}
      </div>

      <DesignPanel
        design={design}
        logo={logo}
        onChange={changeDesign}
        onLogoChange={changeLogo}
      />

      {/* Beside the fields on a computer. On a phone the preview comes before the
          design, and it stays in view while the design is open. The preview has
          no control, so the focus still follows the order on the screen. */}
      <div className="max-lg:contents lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:space-y-6 lg:self-start">
        <div className="z-10 flex justify-center bg-gray-900 max-lg:top-16 max-lg:order-1 max-lg:py-2 max-lg:[@media(min-height:640px)]:group-has-[[data-open=true]]/generator:sticky">
          <Preview
            data={isSample ? SAMPLE_SHORT_LINK : (code?.shortLink ?? normalData)}
            design={design}
            logo={logoFiles?.preview ?? logo?.image ?? null}
            isSample={isSample}
          />
        </div>

        <div className="space-y-4 max-lg:order-3">
          {!isSample ? (
            <Downloads current={downloading} onDownload={handleDownload} />
          ) : account === "signed-out" ? (
            <div>
              <Link href={signInHref} className={cn(primaryButtonClass, "w-full")}>
                <LogIn className="h-5 w-5" aria-hidden="true" />
                سجّل الدخول مجانًا للمتابعة
              </Link>
              <p className="mt-2 text-sm leading-6 text-gray-400">
                نحتاج إلى حساب لنحفظ الرابط لك حتى تغيّره لاحقًا. سيبقى كل ما كتبته هنا بعد
                الدخول.
              </p>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleCreate}
              disabled={account === "unknown"}
              aria-disabled={isCreating}
              className={cn(primaryButtonClass, "w-full")}
            >
              {isCreating || account === "unknown" ? (
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              ) : (
                <PencilLine className="h-5 w-5" aria-hidden="true" />
              )}
              {isCreating ? "جارٍ إنشاء الباركود..." : "أنشئ الباركود القابل للتعديل"}
            </button>
          )}

          {error && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-800 bg-red-950 px-4 py-3 text-sm leading-6 text-red-300"
            >
              <AlertCircle className="mt-1 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {error.text}{" "}
                {error.needsSignIn && (
                  <Link href={signInHref} className={linkClass}>
                    تسجيل الدخول
                  </Link>
                )}
              </span>
            </p>
          )}

          {/* Always rendered, so a screen reader reads the new line. */}
          <div aria-live="polite" className="text-sm leading-6 text-gray-300">
              {isDownloaded && (
              <p>
                <CheckCircle2
                  className="me-1.5 inline h-4 w-4 text-emerald-400"
                  aria-hidden="true"
                />
                بدأ التحميل. جرّب الباركود بكاميرا الجوال قبل الطباعة.
                {!code && account === "signed-in" && (
                  <>
                    {" "}
                    حفظنا نسخة منه في{" "}
                    <Link href={AR_CODES_PATH} className={linkClass}>
                      باركوداتي
                    </Link>
                    .
                  </>
                )}
              </p>
            )}
          </div>

          {!isEmpty && !code && (
            <button
              type="button"
              onClick={startAgain}
              className={cn(secondaryButtonClass, "w-full")}
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              ابدأ من جديد
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

interface CreatedSummaryProps {
  code: CreatedCode;
  saver: ReturnType<typeof useDesignSaver>;
  onStartAgain: () => void;
}

function CreatedSummary({ code, saver, onStartAgain }: CreatedSummaryProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  // The fields and the button that the user pressed are gone.
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
    document.getElementById("generator")?.scrollIntoView({ block: "start" });
  }, []);
  return (
    <section
      aria-labelledby="ar-created"
      className="space-y-4 rounded-xl border border-emerald-900 bg-emerald-950/30 p-4 text-sm leading-6 text-gray-200"
    >
      <h3
        ref={headingRef}
        id="ar-created"
        tabIndex={-1}
        className="flex items-center gap-2 text-lg font-semibold text-white outline-none"
      >
        <CheckCircle2 className="h-5 w-5 text-emerald-400" aria-hidden="true" />
        الباركود جاهز للتحميل والطباعة
      </h3>
      <p>
        يفتح الآن:{" "}
        <bdi dir="ltr" className="break-all text-white">
          {toReadableAddress(code.destination)}
        </bdi>
      </p>
      <p>
        تجده دائمًا في «باركوداتي». من هناك تغيّر الرابط وتشاهد عدد المسحات، ولا تحتاج إلى طباعة
        جديدة.
      </p>
      <div className="flex flex-wrap gap-2">
        <Link href={`${AR_CODES_PATH}/${code.id}`} className={secondaryButtonClass}>
          <PencilLine className="h-4 w-4" aria-hidden="true" />
          غيّر الرابط أو شاهد المسحات
        </Link>
        <button type="button" onClick={onStartAgain} className={secondaryButtonClass}>
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          أنشئ باركودًا آخر
        </button>
      </div>
      {saver.state === "saving" && <p className="text-gray-400">نحفظ الشكل الجديد...</p>}
      {saver.state === "error" && (
        <p className="text-red-300">
          تعذّر حفظ الشكل الجديد.{" "}
          <button type="button" onClick={saver.retry} className={linkClass}>
            حاول مرة أخرى
          </button>
        </p>
      )}
    </section>
  );
}
