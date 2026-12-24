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
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { Account } from "@/lib/ar/account";
import {
  ApiError,
  countEditableCode,
  createEditableCode,
  getVisualPayload,
  type EditableCode,
  type GeneratePayload,
  type Reservation,
} from "@/lib/ar/api";
import { DesignSaver, type DesignSaveState } from "@/lib/ar/design-saver";
import { EMPTY_WORK, withLogo, type Design, type GeneratorWork } from "@/lib/ar/draft";
import {
  EMPTY_FORM,
  getFormContent,
  withPhoneCountry,
  type ArQRType,
  type ContentForm,
} from "@/lib/ar/form";
import { SAMPLE_SHORT_LINK } from "@/lib/ar/format";
import { toReadableAddress } from "@/lib/ar/link";
import { describeApiError } from "@/lib/ar/messages";
import { AR_CODES_PATH, AR_GENERATOR_PATH, AR_SIGN_IN_PATH } from "@/lib/ar/paths";
import { waitAtMost } from "@/lib/background-request";
import { buildQRData, getTrackableDestination, TRACKABLE_TYPES } from "@/lib/qr";
import { getSignInHref } from "@/lib/sign-in";
import { cn } from "@/lib/utils";
import { Address } from "../address";
import { linkClass, primaryButtonClass, secondaryButtonClass } from "../styles";
import { useAccount } from "../use-account";
import { ContentFields, getProblemFieldId } from "./content-fields";
import { DesignPanel } from "./design-panel";
import { Downloads, FileNote } from "./downloads";
import { Preview } from "./preview";
import { PrintWidth } from "./print-width";
import { RadioTiles, type RadioTile } from "./radio-tiles";
import { useCodeFiles, type CurrentCode } from "./use-code-files";
import { useDesignSaver } from "./use-design-saver";
import { useLogo } from "./use-logo";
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
    description: "يفتح الرابط مباشرة، بدون حساب، ولا ينتهي.",
    icon: Zap,
  },
  {
    value: "editable",
    label: "باركود قابل للتعديل",
    description: "غيّر الرابط بعد الطباعة وشاهد عدد المسحات، مجانًا وبدون إعلانات.",
    icon: PencilLine,
  },
];

/** The button or link for the next step of an editable code. */
const NEXT_STEP_ID = "ar-next-step";

/** A slow save must not keep the user on the page. */
const MAX_WAIT_FOR_SAVE_MS = 4000;

interface CreatedCode extends EditableCode {
  destination: string;
  saver: DesignSaver;
}

/** An error of the last action. The sign-in link shows for an ended session. */
interface ActionError {
  text: string;
  needsSignIn?: boolean;
}

/** Starts again when a signed-in user signs out or changes, or when the session
 * ends, so the next user does not see the work. A sign-in keeps the work. */
export function ArabicGenerator() {
  const account = useAccount();
  const { userId } = account;
  const [visit, setVisit] = useState({ userId, number: 0 });
  if (userId !== undefined && userId !== visit.userId) {
    setVisit({ userId, number: visit.userId ? visit.number + 1 : visit.number });
  }
  return <Generator key={visit.number} account={account} />;
}

function Generator({ account }: { account: Account }) {
  const [code, setCode] = useState<CreatedCode | null>(null);
  const { work, changeWork, hasHiddenWork } = useWork(account, code !== null);
  /** The work before "start again", until the user enters something new. */
  const [removedWork, setRemovedWork] = useState<GeneratorWork | null>(null);
  const [showProblem, setShowProblem] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<ActionError | null>(null);
  const reservation = useRef<Reservation | null>(null);

  const { type, design, logo } = work;
  // The first render never has this type.
  const form = type === "WHATSAPP" ? withPhoneCountry(work.form) : work.form;
  const isEditable = work.isEditable;
  const content = getFormContent(type, form, isEditable);
  const visual = getVisualPayload(design, logo);
  const saveState = useDesignSaver(code?.saver ?? null, visual);
  const isSignedIn = account.state === "signed-in";
  const files = useCodeFiles({
    type,
    design,
    logo,
    isSignedIn,
    onError: (text) => setError(text === null ? null : { text }),
  });
  const isEmpty = JSON.stringify(work) === JSON.stringify(EMPTY_WORK);

  /** Each change also removes the lines about the last action. */
  const change = (next: (current: GeneratorWork) => GeneratorWork) => {
    changeWork(next);
    setError(null);
    setRemovedWork(null);
    files.clear();
  };
  const changeForm = (changes: Partial<ContentForm>) => {
    change((current) => ({ ...current, form: { ...current.form, ...changes } }));
    setShowProblem(false);
  };
  const changeDesign = (changes: Partial<Design>) =>
    change((current) => ({ ...current, design: { ...current.design, ...changes } }));
  const logoFile = useLogo((next) => change((current) => withLogo(current, next)));
  const changeType = (next: ArQRType) => {
    change((current) => ({
      ...current,
      type: next,
      isEditable: current.isEditable && TRACKABLE_TYPES.has(next),
    }));
    setShowProblem(false);
  };
  const makeEditable = () => {
    flushSync(() => change((current) => ({ ...current, isEditable: true })));
    // The button that the user pressed is gone.
    document.getElementById(NEXT_STEP_ID)?.focus({ preventScroll: true });
  };
  const startAgain = () => {
    if (code) {
      // The design and the country stay for the next code.
      change((current) => ({
        ...current,
        form: { ...EMPTY_FORM, phoneCountry: current.form.phoneCountry },
      }));
    } else {
      change(() => EMPTY_WORK);
      setRemovedWork(work);
      logoFile.reset();
    }
    setCode(null);
    setShowProblem(false);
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

  /** The code for a file, or null when it is not ready. */
  const getCode = (): CurrentCode | null => {
    // A file would not have the new logo.
    if (logoFile.isPreparing) return null;
    if (code) return { data: code.shortLink, payload: null };
    const payload = getPayload(true);
    return payload && { data: buildQRData(payload.type, payload.content), payload };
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
        saver: new DesignSaver(created.id, visual, created.hasSentDesign ? visual : null),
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
          <CreatedSummary code={code} saveState={saveState} onStartAgain={startAgain} />
        ) : (
          <>
            {hasHiddenWork && (
              <p
                role="alert"
                className="rounded-xl border border-gray-700 px-4 py-3 text-sm leading-6 text-gray-200"
              >
                لم تعد مسجّل الدخول، فأخفينا عملك. سجّل الدخول بالحساب نفسه ليعود، ما عدا بيانات
                الواي فاي.{" "}
                <Link href={signInHref} className={linkClass}>
                  تسجيل الدخول
                </Link>
              </p>
            )}
            {removedWork && <UndoLine onUndo={() => change(() => removedWork)} />}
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
              hasFileHelp
              onChange={changeForm}
              // It never removes the text here: the page would move below the
              // pointer, and the click that left the field would miss.
              onLeave={() => {
                if (content.status === "invalid") setShowProblem(true);
              }}
            />
            {TRACKABLE_TYPES.has(type) && (
              <RadioTiles
                name="ar-mode"
                legend="نوع الباركود"
                options={MODE_TILES}
                value={isEditable ? "editable" : "normal"}
                onChange={(mode) => {
                  change((current) => ({ ...current, isEditable: mode === "editable" }));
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
        isPreparing={logoFile.isPreparing}
        problem={logoFile.problem}
        onDesignChange={changeDesign}
        onChoose={logoFile.choose}
        onRemove={logoFile.remove}
      />

      {/* Beside the fields on a computer. On a phone the preview comes before the
          design, and it stays in view while the design is open. The preview has
          no control, so the focus still follows the order on the screen. */}
      <div className="max-lg:contents lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:space-y-6 lg:self-start">
        <div className="z-10 flex justify-center bg-gray-900 max-lg:top-16 max-lg:order-1 max-lg:py-2 max-lg:[@media(min-height:640px)]:group-has-[[data-open=true]]/generator:sticky">
          <Preview
            data={isSample ? SAMPLE_SHORT_LINK : (code?.shortLink ?? normalData)}
            design={design}
            logo={logo && (logoFile.preview ?? logo.image)}
            isSample={isSample}
          />
        </div>

        <div className="space-y-4 max-lg:order-3">
          {!isSample ? (
            <>
              {!code && normalData && (
                <PrintWidth
                  content={normalData}
                  // The level of the logo that the user chose, before it is
                  // ready: the buttons below must not move at that moment.
                  level={logoFile.isPreparing ? "H" : design.errorCorrection}
                  onMakeEditable={TRACKABLE_TYPES.has(type) ? makeEditable : undefined}
                />
              )}
              <Downloads
                current={files.current}
                isWaiting={logoFile.isPreparing}
                onDownload={(format) => files.download(format, getCode)}
                onShare={() => files.share(getCode)}
              />
            </>
          ) : account.state === "signed-out" ? (
            <div>
              <Link
                id={NEXT_STEP_ID}
                href={signInHref}
                className={cn(primaryButtonClass, "w-full")}
              >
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
              id={NEXT_STEP_ID}
              type="button"
              onClick={handleCreate}
              disabled={account.state === "unknown"}
              aria-disabled={isCreating}
              className={cn(primaryButtonClass, "w-full")}
            >
              {isCreating || account.state === "unknown" ? (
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
                  <>
                    سيعود عملك بعد{" "}
                    <Link href={signInHref} className={linkClass}>
                      تسجيل الدخول
                    </Link>
                    .
                  </>
                )}
              </span>
            </p>
          )}

          {/* Always rendered, so a screen reader reads the new line. */}
          <div aria-live="polite" className="text-sm leading-6 text-gray-300">
            {logoFile.isPreparing && !isSample && <p>نجهّز الشعار. يمكنك التحميل بعد لحظات.</p>}
            {files.last && !isSample && <FileNote file={files.last} />}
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

function UndoLine({ onUndo }: { onUndo: () => void }) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  // The button that the user pressed is gone.
  useEffect(() => buttonRef.current?.focus({ preventScroll: true }), []);
  return (
    <p className="flex flex-wrap items-center gap-x-3 rounded-xl border border-gray-700 px-4 py-1 text-sm text-gray-200">
      <span id="ar-removed">حذفنا كل ما أدخلته.</span>
      <button
        ref={buttonRef}
        type="button"
        aria-describedby="ar-removed"
        onClick={onUndo}
        className={cn(linkClass, "min-h-11")}
      >
        تراجع
      </button>
    </p>
  );
}

interface CreatedSummaryProps {
  code: CreatedCode;
  saveState: DesignSaveState;
  onStartAgain: () => void;
}

function CreatedSummary({ code, saveState, onStartAgain }: CreatedSummaryProps) {
  const router = useRouter();
  const codePath = `${AR_CODES_PATH}/${code.id}`;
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
        <Address address={toReadableAddress(code.destination)} className="text-white" />
      </p>
      <p>
        تجده دائمًا في «باركوداتي». من هناك تغيّر الرابط وتشاهد عدد المسحات، ولا تحتاج إلى طباعة
        جديدة.
      </p>
      <div className="flex flex-wrap gap-2">
        <Link
          href={codePath}
          className={secondaryButtonClass}
          onNavigate={(event) => {
            if (!code.saver.hasChanges()) return;
            // The next page shows the stored design, so save it first.
            event.preventDefault();
            void waitAtMost(code.saver.flush(), MAX_WAIT_FOR_SAVE_MS).then(() =>
              router.push(codePath),
            );
          }}
        >
          <PencilLine className="h-4 w-4" aria-hidden="true" />
          غيّر الرابط أو شاهد المسحات
        </Link>
        <button type="button" onClick={onStartAgain} className={secondaryButtonClass}>
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          أنشئ باركودًا آخر
        </button>
      </div>
      {saveState === "saving" && <p className="text-gray-400">نحفظ الشكل الجديد...</p>}
      {saveState === "error" && (
        <p className="text-red-300">
          تعذّر حفظ الشكل الجديد.{" "}
          <button type="button" onClick={code.saver.flush} className={linkClass}>
            حاول مرة أخرى
          </button>
        </p>
      )}
    </section>
  );
}
