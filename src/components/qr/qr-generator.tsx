"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import {
  Loader2,
  Zap,
  BarChart3,
  LogIn,
  Lock,
  ChevronDown,
  FileImage,
  FileCode2,
  FileText,
  Square,
  Link as LinkIcon,
  Wifi,
  Contact,
  Mail,
  MessageSquare,
  MessageCircle,
  Type,
  Circle,
  RectangleHorizontal,
  Diamond,
  Sparkles,
  Gem,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock3,
  ExternalLink,
  ImagePlus,
  Star,
  X,
} from "lucide-react";
import { useUser } from "@clerk/nextjs";
import NextLink from "next/link";
import { usePathname } from "next/navigation";
import { QRPreview } from "./qr-preview";
import { QRTypeFields } from "./qr-type-fields";
import {
  buildQRData,
  getTrackableDestination,
  DEFAULT_LOGO_OVERSCAN,
  DEFAULT_LOGO_MARGIN,
  DEFAULT_LOGO_SIZE,
  LOGO_MARGIN_MAX,
  LOGO_MARGIN_MIN,
  LOGO_OVERSCAN_MAX,
  LOGO_OVERSCAN_MIN,
  LOGO_SIZE_MAX,
  LOGO_SIZE_MIN,
  TRACKABLE_TYPES,
  type QRTypeValue,
  type QRDotType,
  type QRCornerSquareType,
  type QRCornerDotType,
} from "@/lib/qr";
import { GITHUB_REPOSITORY_URL } from "@/lib/constants";
import {
  getGeneratorPath,
  getGeneratorSignInHref,
  getSessionStorage,
  saveGeneratorDraft,
  takeGeneratorDraft,
  type GeneratorDraft,
} from "@/lib/generator-draft";
import { cn } from "@/lib/utils";
import {
  getPreparedLogoSize,
  getRenderErrorMessage,
} from "@/lib/qr-styling-options";
import {
  renderQRBlob,
  downloadBlob,
  EXPORT_SIZE,
  type DownloadFormat,
  type ErrorCorrection,
} from "@/lib/qr-export";
import {
  downloadCancelsRequests,
  postInBackground,
  waitAtMost,
} from "@/lib/background-request";

interface QRGeneratorProps {
  defaultType?: QRTypeValue;
  compact?: boolean;
}

type TrackedStatus =
  | "idle"
  | "preparing"
  | "renewing"
  | "ready"
  | "activating"
  | "active"
  | "destination-changed"
  | "error";

interface TrackedReservation {
  reservationId: string;
  qrData: string;
  expiresAt: string;
}

const TRACKED_RESERVATION_KEY = "qr-anvil:tracked-reservation";
const TRACKED_RENEW_INTERVAL_MS = 5 * 60 * 1000;
const TRACKED_INPUT_DELAY_MS = 500;
// The longest time that a download waits for a count or save request that
// cannot use keepalive.
const REQUESTS_BEFORE_DOWNLOAD_MAX_WAIT_MS = 4000;

// The same check as the reservation API, so no request is sent for an
// address that the server refuses.
function hasTrackableDestination(type: QRTypeValue, content: string): boolean {
  return getTrackableDestination(type, content) !== null;
}

function readTrackedReservation(value: unknown): TrackedReservation | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Record<string, unknown>;
  if (
    typeof candidate.reservationId !== "string" ||
    typeof candidate.qrData !== "string" ||
    typeof candidate.expiresAt !== "string"
  ) {
    return null;
  }
  return {
    reservationId: candidate.reservationId,
    qrData: candidate.qrData,
    expiresAt: candidate.expiresAt,
  };
}

const QR_TYPE_OPTIONS: { value: QRTypeValue; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { value: "URL", label: "URL", icon: LinkIcon },
  { value: "WIFI", label: "Wi-Fi", icon: Wifi },
  { value: "VCARD", label: "vCard", icon: Contact },
  { value: "EMAIL", label: "Email", icon: Mail },
  { value: "SMS", label: "SMS", icon: MessageSquare },
  { value: "WHATSAPP", label: "WhatsApp", icon: MessageCircle },
  { value: "PDF", label: "PDF", icon: FileText },
  { value: "PLAIN_TEXT", label: "Text", icon: Type },
];

const DOT_STYLES: { value: QRDotType; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { value: "square", label: "Square", icon: Square },
  { value: "dots", label: "Dots", icon: Circle },
  { value: "rounded", label: "Rounded", icon: RectangleHorizontal },
  { value: "extra-rounded", label: "Smooth", icon: Gem },
  { value: "classy", label: "Classy", icon: Diamond },
  { value: "classy-rounded", label: "Elegant", icon: Sparkles },
];

const CORNER_SQUARE_STYLES: { value: QRCornerSquareType; label: string }[] = [
  { value: "square", label: "Square" },
  { value: "dot", label: "Dot" },
  { value: "extra-rounded", label: "Rounded" },
];

const CORNER_DOT_STYLES: { value: QRCornerDotType; label: string }[] = [
  { value: "square", label: "Square" },
  { value: "dot", label: "Dot" },
];

const LOGO_FILE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const MAX_LOGO_FILE_SIZE = 5 * 1024 * 1024;
const MAX_LOGO_DATA_URL_LENGTH = 750_000;
const MAX_PREVIEW_LOGO_SIDE = 768;
const STORED_LOGO_SIDES = [1536, 1280, 1024, 768, 640, 512] as const;
const STORED_LOGO_QUALITIES = [0.98, 0.94, 0.9, 0.86, 0.78, 0.7] as const;

interface PreparedLogo {
  preview: string;
  master: string;
  stored: string;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === "string"
        ? resolve(reader.result)
        : reject(new Error("The image could not be read."));
    reader.onerror = () => reject(new Error("The image could not be read."));
    reader.readAsDataURL(blob);
  });
}

function loadLogoImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new window.Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Choose a valid PNG, JPG, or WebP image."));
    };
    image.src = objectUrl;
  });
}

async function prepareLogoVariant(
  image: HTMLImageElement,
  maxSide: number,
  qualities: readonly number[],
  maxDataUrlLength = MAX_LOGO_DATA_URL_LENGTH,
) {
  const preparedSize = getPreparedLogoSize(
    image.naturalWidth,
    image.naturalHeight,
    maxSide,
  );
  const canvas = document.createElement("canvas");
  canvas.width = preparedSize.width;
  canvas.height = preparedSize.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("The image could not be prepared.");
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  const makeBlob = (type: "image/png" | "image/webp", quality?: number) =>
    new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("The image could not be prepared."))),
        type,
        quality
      );
    });

  const pngDataUrl = await blobToDataUrl(await makeBlob("image/png"));
  if (pngDataUrl.length <= maxDataUrlLength) return pngDataUrl;

  for (const quality of qualities) {
    const dataUrl = await blobToDataUrl(await makeBlob("image/webp", quality));
    if (dataUrl.length <= maxDataUrlLength) return dataUrl;
  }

  throw new Error("This image is too detailed. Choose a simpler or smaller image.");
}

async function prepareLogo(file: File): Promise<PreparedLogo> {
  if (!LOGO_FILE_TYPES.has(file.type)) {
    throw new Error("Choose a PNG, JPG, or WebP image.");
  }
  if (file.size > MAX_LOGO_FILE_SIZE) {
    throw new Error("The image must be 5 MB or smaller.");
  }

  const [image, originalDataUrl] = await Promise.all([
    loadLogoImage(file),
    blobToDataUrl(file),
  ]);
  const preview = await prepareLogoVariant(
    image,
    MAX_PREVIEW_LOGO_SIDE,
    [],
    Number.POSITIVE_INFINITY,
  );

  if (originalDataUrl.length <= MAX_LOGO_DATA_URL_LENGTH) {
    return {
      preview,
      master: originalDataUrl,
      stored: originalDataUrl,
    };
  }

  for (const maxSide of STORED_LOGO_SIDES) {
    try {
      const stored = await prepareLogoVariant(
        image,
        maxSide,
        STORED_LOGO_QUALITIES,
      );
      return {
        preview,
        master: originalDataUrl,
        stored,
      };
    } catch {
      // Try the next size until the best safe stored copy is found.
    }
  }

  throw new Error("This image is too detailed. Choose a simpler or smaller image.");
}

/* ── Component ── */

export function QRGenerator({ defaultType = "URL", compact = false }: QRGeneratorProps) {
  const { isSignedIn } = useUser();
  const pathname = usePathname();
  const [content, setContent] = useState("");
  const [type, setType] = useState<QRTypeValue>(defaultType);
  const [fgColor, setFgColor] = useState("#000000");
  const [bgColor, setBgColor] = useState("#FFFFFF");
  const [transparentBg, setTransparentBg] = useState(false);
  const [isDirect, setIsDirect] = useState(true);
  const [downloadingFormat, setDownloadingFormat] = useState<DownloadFormat | null>(null);
  // The star link shows only after a download has started, never before.
  const [hasDownloaded, setHasDownloaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The last download error. A change of the logo or the Scan Reliability
  // can make the code fit, so it clears this error (and no other error).
  const downloadErrorRef = useRef<string | null>(null);
  const [errorCorrection, setErrorCorrection] = useState<ErrorCorrection>("M");
  const [dotType, setDotType] = useState<QRDotType>("square");
  const [cornerSquareType, setCornerSquareType] = useState<QRCornerSquareType>("square");
  const [cornerDotType, setCornerDotType] = useState<QRCornerDotType>("square");
  const [logoMasterImage, setLogoMasterImage] = useState<string | null>(null);
  const [logoPreviewImage, setLogoPreviewImage] = useState<string | null>(null);
  const [logoStoredImage, setLogoStoredImage] = useState<string | null>(null);
  const [logoSize, setLogoSize] = useState(DEFAULT_LOGO_SIZE);
  const [logoMargin, setLogoMargin] = useState(DEFAULT_LOGO_MARGIN);
  const [logoOverscan, setLogoOverscan] = useState(DEFAULT_LOGO_OVERSCAN);
  const [logoName, setLogoName] = useState("");
  const [logoError, setLogoError] = useState<string | null>(null);
  const [trackedReservation, setTrackedReservation] =
    useState<TrackedReservation | null>(null);
  const [trackedStatus, setTrackedStatus] = useState<TrackedStatus>("idle");
  const [activeQRCodeId, setActiveQRCodeId] = useState<string | null>(null);
  const [activeDestinationKey, setActiveDestinationKey] = useState<string | null>(null);
  const [designSaveState, setDesignSaveState] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const logoInputRef = useRef<HTMLInputElement>(null);
  // The payload of the last Direct code that was counted (and saved).
  const directSavedKeyRef = useRef<string | null>(null);
  const trackedReservationRef = useRef<TrackedReservation | null>(null);
  // The draft that this page showed again after a sign-in.
  const [restoredDraft, setRestoredDraft] = useState<GeneratorDraft | null>(null);
  const reservationRequestRef = useRef(0);
  const lastReservationCheckRef = useRef(0);
  const lastSavedDesignKeyRef = useRef<string | null>(null);

  const effectiveBgColor = transparentBg ? "transparent" : bgColor;
  const hasLargeLogo = logoSize > DEFAULT_LOGO_SIZE;
  const directQRData = content ? buildQRData(type, content) : "";
  const trackableDestination = getTrackableDestination(type, content);
  const destinationKey = trackableDestination
    ? `${type}:${trackableDestination}`
    : null;
  const trackedDestinationChanged =
    !!activeQRCodeId &&
    !!activeDestinationKey &&
    activeDestinationKey !== destinationKey;
  const effectiveTrackedStatus: TrackedStatus =
    trackedStatus === "activating"
      ? "activating"
      : trackedDestinationChanged
        ? "destination-changed"
        : activeQRCodeId
          ? "active"
          : trackedStatus;
  const qrData = isDirect
    ? directQRData
    : effectiveTrackedStatus === "ready" ||
        effectiveTrackedStatus === "renewing" ||
        effectiveTrackedStatus === "active" ||
        effectiveTrackedStatus === "destination-changed"
      ? trackedReservation?.qrData ?? ""
      : "";

  const visualPayload = {
    foregroundColor: fgColor,
    backgroundColor: effectiveBgColor,
    size: EXPORT_SIZE,
    errorCorrection,
    dotType,
    cornerSquareType,
    cornerDotType,
    logoSize,
    logoMargin,
    logoOverscan,
    logoUrl: logoStoredImage,
  };
  const visualKey = JSON.stringify(visualPayload);

  const getGeneratePayload = useCallback(
    (direct: boolean) => ({
      type,
      content,
      ...visualPayload,
      isDirect: direct,
    }),
    // visualKey contains every visual option in visualPayload.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [type, content, visualKey],
  );

  const ensureTrackedReservation = useCallback(
    async (
      currentType: QRTypeValue,
      currentContent: string,
      options: { quiet?: boolean; forceNew?: boolean } = {},
    ): Promise<TrackedReservation | null> => {
      if (!hasTrackableDestination(currentType, currentContent)) return null;

      const requestId = ++reservationRequestRef.current;
      const existing = options.forceNew ? null : trackedReservationRef.current;
      if (!options.quiet) {
        setTrackedStatus(existing ? "renewing" : "preparing");
      }

      const request = (reservationId: string | null) =>
        fetch(
          reservationId
            ? `/api/qr/reservations/${reservationId}`
            : "/api/qr/reservations",
          {
            method: reservationId ? "PATCH" : "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ type: currentType, content: currentContent }),
          },
        );

      try {
        let response = await request(existing?.reservationId ?? null);
        if (existing && (response.status === 404 || response.status === 409)) {
          response = await request(null);
        }
        const data: unknown = await response.json().catch(() => null);
        if (!response.ok) {
          const message =
            data && typeof data === "object" && "error" in data
              ? String((data as { error: unknown }).error)
              : "Could not prepare the Tracked preview.";
          throw new Error(message);
        }
        const reservation = readTrackedReservation(data);
        if (!reservation) throw new Error("The server returned an invalid Tracked preview.");
        if (requestId !== reservationRequestRef.current) return null;

        trackedReservationRef.current = reservation;
        setTrackedReservation(reservation);
        setTrackedStatus("ready");
        setError(null);
        lastReservationCheckRef.current = Date.now();
        try {
          window.sessionStorage.setItem(
            TRACKED_RESERVATION_KEY,
            JSON.stringify(reservation),
          );
        } catch {
          // The reservation still works when browser storage is unavailable.
        }
        return reservation;
      } catch (reservationError) {
        if (requestId !== reservationRequestRef.current) return null;
        setTrackedStatus("error");
        setError(
          reservationError instanceof Error
            ? reservationError.message
            : "Could not prepare the Tracked preview.",
        );
        return null;
      }
    },
    [],
  );

  useEffect(() => {
    try {
      const stored = window.sessionStorage.getItem(TRACKED_RESERVATION_KEY);
      if (!stored) return;
      const reservation = readTrackedReservation(JSON.parse(stored));
      if (reservation) trackedReservationRef.current = reservation;
    } catch {
      // The server lease is still authoritative when browser storage is invalid.
    }
  }, []);

  // Back from the sign-in: show the type, the mode, and (for URL, PDF, and
  // Plain Text) the content again. The draft is read after the first frame, so the server
  // HTML and the first client render stay the same (no hydration mismatch).
  // It is read in the frame callback, not in the effect body, so a second
  // effect run (React Strict Mode in development) does not lose it.
  useEffect(() => {
    const path = getGeneratorPath(pathname);
    let scrollFrame = 0;
    const frame = window.requestAnimationFrame(() => {
      const storage = getSessionStorage();
      const draft = storage ? takeGeneratorDraft(storage, path) : null;
      if (!draft) return;
      setType(draft.type);
      setContent(draft.content);
      setIsDirect(draft.isDirect || !TRACKABLE_TYPES.has(draft.type));
      setRestoredDraft(draft);
      scrollFrame = window.requestAnimationFrame(() => {
        document.getElementById("generator")?.scrollIntoView({ block: "start" });
      });
    });
    return () => {
      window.cancelAnimationFrame(frame);
      window.cancelAnimationFrame(scrollFrame);
    };
    // Only on mount: the draft belongs to the page that loads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (isDirect || !isSignedIn || !destinationKey || activeQRCodeId) return;

    const timer = window.setTimeout(() => {
      void ensureTrackedReservation(type, content);
    }, TRACKED_INPUT_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [
    activeQRCodeId,
    content,
    destinationKey,
    ensureTrackedReservation,
    isDirect,
    isSignedIn,
    type,
  ]);

  useEffect(() => {
    if (isDirect || !isSignedIn || activeQRCodeId || !destinationKey) return;

    const renew = () => {
      if (
        document.visibilityState === "visible" &&
        Date.now() - lastReservationCheckRef.current > 10_000
      ) {
        void ensureTrackedReservation(type, content, { quiet: true });
      }
    };
    const interval = window.setInterval(renew, TRACKED_RENEW_INTERVAL_MS);
    window.addEventListener("focus", renew);
    document.addEventListener("visibilitychange", renew);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", renew);
      document.removeEventListener("visibilitychange", renew);
    };
  }, [
    activeQRCodeId,
    content,
    destinationKey,
    ensureTrackedReservation,
    isDirect,
    isSignedIn,
    type,
  ]);

  useEffect(() => {
    if (!activeQRCodeId || lastSavedDesignKeyRef.current === visualKey) return;
    setDesignSaveState("saving");
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/qr/${activeQRCodeId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: visualKey,
        });
        if (!response.ok) throw new Error("Design save failed");
        lastSavedDesignKeyRef.current = visualKey;
        setDesignSaveState("saved");
      } catch {
        setDesignSaveState("error");
      }
    }, 800);
    return () => window.clearTimeout(timer);
  }, [activeQRCodeId, visualKey]);

  const handleCreateTracked = useCallback(async () => {
    if (!isSignedIn || !destinationKey || trackedStatus === "activating") return;
    setError(null);

    if (activeQRCodeId) {
      if (!trackedDestinationChanged) return;
      setTrackedStatus("activating");
      try {
        const response = await fetch(`/api/qr/${activeQRCodeId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ destinationUrl: buildQRData(type, content) }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Could not update the destination.");
        setActiveDestinationKey(destinationKey);
        setTrackedStatus("active");
      } catch (updateError) {
        setTrackedStatus("destination-changed");
        setError(
          updateError instanceof Error
            ? updateError.message
            : "Could not update the destination.",
        );
      }
      return;
    }

    let reservation = await ensureTrackedReservation(type, content, { quiet: true });
    if (!reservation) return;
    setTrackedStatus("activating");

    const activate = (current: TrackedReservation) =>
      fetch(`/api/qr/reservations/${current.reservationId}/activate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(getGeneratePayload(false)),
      });

    try {
      let response = await activate(reservation);
      if (response.status === 409) {
        reservation =
          (await ensureTrackedReservation(type, content, {
            quiet: true,
            forceNew: true,
          })) ?? reservation;
        setTrackedStatus("activating");
        response = await activate(reservation);
      }
      const data = await response.json().catch(() => ({}));
      if (!response.ok || typeof data.id !== "string" || typeof data.qrData !== "string") {
        throw new Error(data.error || "Could not create the Tracked QR code.");
      }

      const activeReservation = { ...reservation, qrData: data.qrData };
      trackedReservationRef.current = activeReservation;
      setTrackedReservation(activeReservation);
      setActiveQRCodeId(data.id);
      setActiveDestinationKey(destinationKey);
      lastSavedDesignKeyRef.current = visualKey;
      setDesignSaveState("saved");
      setTrackedStatus("active");
      try {
        window.sessionStorage.removeItem(TRACKED_RESERVATION_KEY);
      } catch {
        // The active QR code no longer depends on browser storage.
      }
      postInBackground("/api/qr/track", JSON.stringify({ type }));
    } catch (activationError) {
      setTrackedStatus("ready");
      setError(
        activationError instanceof Error
          ? activationError.message
          : "Could not create the Tracked QR code.",
      );
    }
  }, [
    activeQRCodeId,
    content,
    destinationKey,
    ensureTrackedReservation,
    getGeneratePayload,
    isSignedIn,
    trackedDestinationChanged,
    trackedStatus,
    type,
    visualKey,
  ]);

  const handleDownload = useCallback(async (format: DownloadFormat) => {
    if (!content || downloadingFormat) return;
    if (!isDirect && !isSignedIn) return;
    if (!isDirect && (!activeQRCodeId || trackedDestinationChanged)) {
      setError("Create the Tracked QR code before you download it.");
      return;
    }

    setDownloadingFormat(format);
    setError(null);

    try {
      const saveKey = JSON.stringify(getGeneratePayload(true));
      const qrDataToEncode = isDirect
        ? buildQRData(type, content)
        : trackedReservationRef.current?.qrData ?? "";
      if (!qrDataToEncode) throw new Error("The QR code is not ready.");

      const blob = await renderQRBlob({
        data: qrDataToEncode,
        format,
        fgColor,
        bgColor: effectiveBgColor,
        errorCorrection,
        dotType,
        cornerSquareType,
        cornerDotType,
        logoImage: logoMasterImage,
        logoSize,
        logoMargin,
        logoOverscan,
      });
      // Count and save a Direct code only after it renders, so content that
      // does not fit in one QR code is never counted or saved. Each design
      // counts once: another format of the same code is not a new code.
      // The requests start before the download, and they use keepalive
      // when the body fits: Safari and the other iOS browsers cancel open
      // requests when a download starts.
      if (isDirect && directSavedKeyRef.current !== saveKey) {
        directSavedKeyRef.current = saveKey;
        const withoutKeepalive: Promise<void>[] = [];
        // Anonymous counter: records only the QR type, never the content.
        const count = postInBackground("/api/qr/track", JSON.stringify({ type }));
        if (!count.keepalive) withoutKeepalive.push(count.done);
        // Save Direct codes to the account when signed in. A save failure
        // does not stop the download.
        if (isSignedIn) {
          const save = postInBackground("/api/qr/generate", saveKey);
          if (!save.keepalive) withoutKeepalive.push(save.done);
        }
        // A body that does not fit in the keepalive limit (for example a
        // design with a logo file of about 35 KB or more) goes as a normal
        // request. In a browser that cancels it at the download, the download
        // waits a short time for it.
        if (withoutKeepalive.length > 0 && downloadCancelsRequests()) {
          await waitAtMost(
            Promise.all(withoutKeepalive),
            REQUESTS_BEFORE_DOWNLOAD_MAX_WAIT_MS,
          );
        }
      }

      downloadBlob(blob, `qr-anvil-${type.toLowerCase()}.${format}`);
      setHasDownloaded(true);
    } catch (downloadError) {
      const message =
        getRenderErrorMessage(downloadError, {
          hasLogo: !!logoMasterImage,
          level: errorCorrection,
          editable: true,
        }) ?? "Failed to generate the QR code. Please try again.";
      downloadErrorRef.current = message;
      setError(message);
    } finally {
      setDownloadingFormat(null);
    }
  }, [activeQRCodeId, content, downloadingFormat, effectiveBgColor, errorCorrection, fgColor, getGeneratePayload, isDirect, isSignedIn, logoMargin, logoMasterImage, logoOverscan, logoSize, cornerDotType, cornerSquareType, dotType, trackedDestinationChanged, type]);

  const handleContentChange = useCallback((value: string) => {
    setContent(value);
    setError(null);
  }, []);

  const clearDownloadError = useCallback(() => {
    setError((current) =>
      current !== null && current === downloadErrorRef.current ? null : current,
    );
  }, []);

  const resetTrackedSession = useCallback(() => {
    reservationRequestRef.current += 1;
    trackedReservationRef.current = null;
    setTrackedReservation(null);
    setTrackedStatus("idle");
    setActiveQRCodeId(null);
    setActiveDestinationKey(null);
    setDesignSaveState("idle");
    lastSavedDesignKeyRef.current = null;
    try {
      window.sessionStorage.removeItem(TRACKED_RESERVATION_KEY);
    } catch {
      // Expired server reservations remain safe when browser storage is unavailable.
    }
  }, []);

  const handleLogoChange = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;

    setLogoError(null);
    try {
      const prepared = await prepareLogo(file);
      setLogoMasterImage(prepared.master);
      setLogoPreviewImage(prepared.preview);
      setLogoStoredImage(prepared.stored);
      setLogoName(file.name);
      setErrorCorrection("H");
      clearDownloadError();
    } catch (logoUploadError) {
      setLogoError(
        logoUploadError instanceof Error
          ? logoUploadError.message
          : "The image could not be prepared."
      );
    }
  }, [clearDownloadError]);

  const removeLogo = useCallback(() => {
    setLogoMasterImage(null);
    setLogoPreviewImage(null);
    setLogoStoredImage(null);
    setLogoName("");
    setLogoError(null);
    clearDownloadError();
  }, [clearDownloadError]);

  const showSignInPrompt = !isDirect && !isSignedIn;
  // After the sign-in, Clerk returns to this page; the draft keeps the input.
  const signInHref = getGeneratorSignInHref(pathname);
  const rememberDraft = (event: React.MouseEvent<HTMLAnchorElement>) => {
    // A new tab or window does not share this tab's sessionStorage.
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    const storage = getSessionStorage();
    if (storage) {
      saveGeneratorDraft(storage, {
        path: getGeneratorPath(pathname),
        type,
        isDirect,
        content,
      });
    }
  };
  const needsLoginForType = type !== "URL" && !isSignedIn;
  const needsLoginForFormat = !isSignedIn;
  const trackedActionPending =
    effectiveTrackedStatus === "preparing" ||
    effectiveTrackedStatus === "renewing" ||
    effectiveTrackedStatus === "activating";
  const trackedDownloadReady =
    !!activeQRCodeId &&
    !trackedDestinationChanged &&
    effectiveTrackedStatus === "active";
  const reservationExpiry = trackedReservation
    ? new Date(trackedReservation.expiresAt).toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit",
      })
    : null;

  return (
    <>
      <div
        id="generator"
        className={cn(
          // scroll-mt: the sticky header must not cover the top of the form
          // after a jump to #generator.
          "grid scroll-mt-20 gap-8",
          compact ? "grid-cols-1" : "grid-cols-1 lg:grid-cols-2"
        )}
      >
        {/* Left: Form */}
        <div className="space-y-5">
          {/* QR Type selector */}
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              QR Type
            </label>
            <div className="flex flex-wrap gap-1.5">
              {QR_TYPE_OPTIONS.map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => {
                    if (value !== type) {
                      resetTrackedSession();
                      setRestoredDraft(null);
                      setType(value);
                      setContent("");
                      setError(null);
                      if (!TRACKABLE_TYPES.has(value)) setIsDirect(true);
                    }
                  }}
                  className={cn(
                    "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all",
                    type === value
                      ? "bg-primary text-white shadow-sm"
                      : "bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-400 dark:hover:bg-gray-700"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Type-specific fields */}
          {/* A restored draft mounts the fields again with its content. */}
          <QRTypeFields
            key={restoredDraft ? `${type}:restored` : type}
            type={type}
            onChange={handleContentChange}
            initialValue={restoredDraft?.content || undefined}
          />

          {/* QR Mode */}
          {TRACKABLE_TYPES.has(type) && (
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              QR Mode
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setIsDirect(true)}
                aria-pressed={isDirect}
                className={cn(
                  "flex items-center gap-2 rounded-xl border-2 px-4 py-3 text-left text-sm font-medium transition-all",
                  isDirect
                    ? "border-primary bg-primary-50 text-primary dark:bg-primary/10"
                    : "border-gray-200 text-gray-600 hover:border-gray-300 dark:border-gray-700 dark:text-gray-400"
                )}
              >
                <Zap className="h-4 w-4" />
                <div>
                  <div>Direct</div>
                  <div className="text-xs font-normal">Open right away</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setIsDirect(false)}
                aria-pressed={!isDirect}
                className={cn(
                  "flex items-center gap-2 rounded-xl border-2 px-4 py-3 text-left text-sm font-medium transition-all",
                  !isDirect
                    ? "border-primary bg-primary-50 text-primary dark:bg-primary/10"
                    : "border-gray-200 text-gray-600 hover:border-gray-300 dark:border-gray-700 dark:text-gray-400"
                )}
              >
                <BarChart3 className="h-4 w-4" />
                <div>
                  <div>Tracked</div>
                  <div className="text-xs font-normal">Analytics enabled</div>
                </div>
              </button>
            </div>
            {!isDirect && isSignedIn && (
              <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                Tracked QR codes redirect through our server. This enables scan analytics and lets you change the destination later.
              </p>
            )}
            {showSignInPrompt && (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-300">
                <LogIn className="h-4 w-4 shrink-0" />
                <span>
                  <NextLink
                    href={signInHref}
                    onClick={rememberDraft}
                    className="font-semibold underline hover:no-underline"
                  >
                    Sign in
                  </NextLink>{" "}
                  to create Tracked QR codes with analytics.
                </span>
              </div>
            )}
          </div>
          )}

          {/* Dot Style */}
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              Pattern Style
            </label>
            <div className="grid grid-cols-6 gap-1.5">
              {DOT_STYLES.map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setDotType(value)}
                  className={cn(
                    "flex flex-col items-center gap-1 rounded-xl border-2 px-2 py-2 text-[10px] font-medium transition-all",
                    dotType === value
                      ? "border-primary bg-primary-50 text-primary dark:bg-primary/10"
                      : "border-gray-200 text-gray-500 hover:border-gray-300 dark:border-gray-700 dark:text-gray-400"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Corner Style */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="bg-color"
                className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300"
              >
                Outer Corners
              </label>
              <div className="flex gap-1.5">
                {CORNER_SQUARE_STYLES.map(({ value, label }) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setCornerSquareType(value)}
                    className={cn(
                      "flex-1 rounded-lg border-2 px-2 py-1.5 text-[10px] font-medium transition-all",
                      cornerSquareType === value
                        ? "border-primary bg-primary-50 text-primary dark:bg-primary/10"
                        : "border-gray-200 text-gray-500 hover:border-gray-300 dark:border-gray-700 dark:text-gray-400"
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                Inner Corners
              </label>
              <div className="flex gap-1.5">
                {CORNER_DOT_STYLES.map(({ value, label }) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setCornerDotType(value)}
                    className={cn(
                      "flex-1 rounded-lg border-2 px-2 py-1.5 text-[10px] font-medium transition-all",
                      cornerDotType === value
                        ? "border-primary bg-primary-50 text-primary dark:bg-primary/10"
                        : "border-gray-200 text-gray-500 hover:border-gray-300 dark:border-gray-700 dark:text-gray-400"
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Center logo */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-3">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                Center Logo
              </label>
              <span className="text-[11px] font-medium text-primary">Free for every QR code</span>
            </div>
            <input
              ref={logoInputRef}
              type="file"
              accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
              onChange={handleLogoChange}
              className="sr-only"
              aria-label="Upload a center logo"
            />
            {logoMasterImage ? (
              <div className="space-y-3">
                <div className="flex items-center gap-3 rounded-xl border border-primary/25 bg-primary-50 p-3 dark:bg-primary/10">
                  <span
                    aria-hidden="true"
                    className="h-12 w-12 shrink-0 rounded-lg border border-gray-200 bg-white bg-contain bg-center bg-no-repeat dark:border-gray-700"
                    style={{ backgroundImage: `url(${logoPreviewImage ?? logoMasterImage})` }}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">
                      {logoName}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Maximum scan recovery is on.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-primary hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:hover:bg-gray-900"
                  >
                    Replace
                  </button>
                  <button
                    type="button"
                    onClick={removeLogo}
                    aria-label="Remove logo"
                    className="rounded-lg p-1.5 text-gray-500 hover:bg-white hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:hover:bg-gray-900"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="rounded-xl border border-gray-200 px-3 py-3 dark:border-gray-700">
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <label
                      htmlFor="logo-size"
                      className={cn(
                        "text-xs font-semibold",
                        hasLargeLogo
                          ? "text-amber-700 dark:text-amber-300"
                          : "text-gray-700 dark:text-gray-300",
                      )}
                    >
                      Logo size
                    </label>
                    <output
                      htmlFor="logo-size"
                      className={cn(
                        "min-w-32 rounded-md px-2 py-1 text-center text-xs font-semibold tabular-nums",
                        hasLargeLogo
                          ? "bg-amber-100/80 text-amber-800 dark:bg-amber-950/30 dark:text-amber-300"
                          : "bg-primary-50 text-primary dark:bg-primary/10",
                      )}
                    >
                      {Math.round(logoSize * 100)}% of center area
                    </output>
                  </div>
                  <input
                    id="logo-size"
                    type="range"
                    min={LOGO_SIZE_MIN * 100}
                    max={LOGO_SIZE_MAX * 100}
                    step={1}
                    value={logoSize * 100}
                    onChange={(event) => setLogoSize(Number(event.target.value) / 100)}
                    aria-valuetext={`${Math.round(logoSize * 100)} percent of the center area`}
                    aria-describedby={
                      hasLargeLogo ? "logo-size-warning" : undefined
                    }
                    className={cn(
                      "h-2 w-full cursor-pointer",
                      hasLargeLogo ? "accent-amber-500" : "accent-primary",
                    )}
                  />
                  <div aria-hidden="true" className="mt-1 flex justify-between text-[11px] text-gray-400 dark:text-gray-500">
                    <span>Smaller</span>
                    <span>Larger</span>
                  </div>
                  {hasLargeLogo && (
                    <p
                      id="logo-size-warning"
                      role="status"
                      className="mt-2 flex items-start gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-300"
                    >
                      <AlertTriangle
                        className="mt-0.5 h-3.5 w-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>
                        Large logo can reduce scan reliability. Test the QR
                        code before you use it.
                      </span>
                    </p>
                  )}
                  <div className="mt-4 border-t border-gray-200 pt-4 dark:border-gray-700">
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <label
                        htmlFor="logo-margin"
                        className="text-xs font-semibold text-gray-700 dark:text-gray-300"
                      >
                        Logo margin
                      </label>
                      <output
                        htmlFor="logo-margin"
                        className="min-w-32 rounded-md bg-primary-50 px-2 py-1 text-center text-xs font-semibold tabular-nums text-primary dark:bg-primary/10"
                      >
                        {Number((logoMargin * 100).toFixed(1))}% of QR width
                      </output>
                    </div>
                    <input
                      id="logo-margin"
                      type="range"
                      min={LOGO_MARGIN_MIN * 100}
                      max={LOGO_MARGIN_MAX * 100}
                      step={0.1}
                      value={logoMargin * 100}
                      onChange={(event) => setLogoMargin(Number(event.target.value) / 100)}
                      aria-valuetext={`${Number((logoMargin * 100).toFixed(1))} percent of the QR width on each side`}
                      className="h-2 w-full cursor-pointer accent-primary"
                    />
                    <div aria-hidden="true" className="mt-1 flex justify-between text-[11px] text-gray-400 dark:text-gray-500">
                      <span>None</span>
                      <span>More</span>
                    </div>
                  </div>
                  <div className="mt-4 border-t border-gray-200 pt-4 dark:border-gray-700">
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <label
                        htmlFor="logo-zoom"
                        className="text-xs font-semibold text-gray-700 dark:text-gray-300"
                      >
                        Logo zoom
                      </label>
                      <output
                        htmlFor="logo-zoom"
                        className="min-w-32 rounded-md bg-primary-50 px-2 py-1 text-center text-xs font-semibold tabular-nums text-primary dark:bg-primary/10"
                      >
                        {Math.round(logoOverscan * 100)}%
                      </output>
                    </div>
                    <input
                      id="logo-zoom"
                      type="range"
                      min={LOGO_OVERSCAN_MIN * 100}
                      max={LOGO_OVERSCAN_MAX * 100}
                      step={1}
                      value={logoOverscan * 100}
                      onChange={(event) =>
                        setLogoOverscan(Number(event.target.value) / 100)
                      }
                      aria-valuetext={`${Math.round(logoOverscan * 100)} percent zoom`}
                      className="h-2 w-full cursor-pointer accent-primary"
                    />
                    <div aria-hidden="true" className="mt-1 flex justify-between text-[11px] text-gray-400 dark:text-gray-500">
                      <span>None</span>
                      <span>More</span>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="flex w-full items-center gap-3 rounded-xl border-2 border-dashed border-gray-300 px-4 py-3 text-left transition-colors hover:border-primary hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 dark:border-gray-700 dark:hover:bg-primary/10"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary dark:bg-primary/10">
                  <ImagePlus className="h-4 w-4" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-gray-900 dark:text-white">
                    Add your logo
                  </span>
                  <span className="block text-xs text-gray-500 dark:text-gray-400">
                    PNG, JPG, or WebP, up to 5 MB
                  </span>
                </span>
              </button>
            )}
            <p className="mt-1.5 text-xs text-gray-500 dark:text-gray-400">
              We resize the image and protect the pattern around it. Test the downloaded code before you print it.
            </p>
            {logoError && (
              <p role="alert" className="mt-2 text-xs text-red-600 dark:text-red-400">
                {logoError}
              </p>
            )}
          </div>

          {/* Colors */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="fg-color"
                className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300"
              >
                Foreground Color
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="fg-color"
                  type="color"
                  value={fgColor}
                  onChange={(e) => setFgColor(e.target.value)}
                  className="h-10 w-10 cursor-pointer rounded-lg border border-gray-300 dark:border-gray-700"
                />
                <input
                  type="text"
                  aria-label="Foreground color hex value"
                  value={fgColor}
                  onChange={(e) => setFgColor(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm uppercase dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                Background Color
              </label>
              <div
                role="group"
                aria-label="Background fill"
                className="grid grid-cols-2 rounded-lg bg-gray-100 p-1 dark:bg-gray-800"
              >
                <button
                  type="button"
                  onClick={() => setTransparentBg(false)}
                  aria-pressed={!transparentBg}
                  className={cn(
                    "flex min-h-8 items-center justify-center gap-1.5 rounded-md border px-2 text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-gray-100 dark:focus-visible:ring-offset-gray-800",
                    !transparentBg
                      ? "border-primary bg-white text-primary shadow-sm dark:bg-gray-900"
                      : "border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="h-3.5 w-3.5 rounded-sm border border-gray-400 bg-white dark:border-gray-500"
                    style={{ backgroundColor: bgColor }}
                  />
                  Color
                </button>
                <button
                  type="button"
                  onClick={() => setTransparentBg(true)}
                  aria-pressed={transparentBg}
                  className={cn(
                    "flex min-h-8 items-center justify-center gap-1.5 rounded-md border px-2 text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-gray-100 dark:focus-visible:ring-offset-gray-800",
                    transparentBg
                      ? "border-primary bg-white text-primary shadow-sm dark:bg-gray-900"
                      : "border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="h-3.5 w-3.5 rounded-sm border border-gray-400 dark:border-gray-500"
                    style={{
                      backgroundColor: "white",
                      backgroundImage:
                        "conic-gradient(#cbd5e1 25%, white 0 50%, #cbd5e1 0 75%, white 0)",
                      backgroundSize: "7px 7px",
                    }}
                  />
                  Transparent
                </button>
              </div>
              <div className={cn("mt-2 flex items-center gap-2", transparentBg && "opacity-40")}>
                <input
                  id="bg-color"
                  type="color"
                  value={bgColor}
                  onChange={(e) => setBgColor(e.target.value)}
                  disabled={transparentBg}
                  className="h-10 w-10 cursor-pointer rounded-lg border border-gray-300 dark:border-gray-700"
                />
                <input
                  type="text"
                  aria-label="Background color hex value"
                  value={transparentBg ? "transparent" : bgColor}
                  onChange={(e) => setBgColor(e.target.value)}
                  disabled={transparentBg}
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm uppercase dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                />
              </div>
            </div>
          </div>

          {/* Error Correction */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-3">
              <label
                htmlFor="error-correction"
                className="block text-sm font-medium text-gray-700 dark:text-gray-300"
              >
                Scan Reliability
              </label>
              {logoMasterImage && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-gray-500 dark:text-gray-400">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  Locked by logo
                </span>
              )}
            </div>
            <div className="relative">
              <select
                id="error-correction"
                value={errorCorrection}
                onChange={(e) => {
                  setErrorCorrection(e.target.value as ErrorCorrection);
                  clearDownloadError();
                }}
                disabled={!!logoMasterImage}
                aria-describedby="error-correction-help"
                className="w-full appearance-none rounded-xl border border-gray-300 bg-white py-2.5 pl-4 pr-11 text-sm shadow-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:border-gray-300 disabled:bg-gray-100 disabled:font-medium disabled:text-gray-500 disabled:shadow-none disabled:opacity-100 dark:border-gray-700 dark:bg-gray-800 dark:text-white dark:disabled:border-gray-700 dark:disabled:bg-gray-800/70 dark:disabled:text-gray-400"
              >
                <option value="L">Basic (7% recovery)</option>
                <option value="M">Recommended (15% recovery)</option>
                <option value="Q">Strong (25% recovery)</option>
                <option value="H">Maximum (30% recovery)</option>
              </select>
              <span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-gray-500 dark:text-gray-400">
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            {logoMasterImage ? (
              <p
                id="error-correction-help"
                role="status"
                className="mt-2 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2 text-xs font-medium text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/15 dark:text-amber-300"
              >
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>
                  Maximum (30% recovery) is required because the logo covers part
                  of the QR pattern.
                </span>
              </p>
            ) : (
              <p
                id="error-correction-help"
                className="mt-1 text-xs text-gray-500 dark:text-gray-400"
              >
                A higher setting helps the code scan if part of it is damaged or
                covered. Use Maximum for small prints.
              </p>
            )}
          </div>

          {!isDirect && isSignedIn && (!activeQRCodeId || trackedDestinationChanged) && (
            <div className="rounded-xl border border-primary/25 bg-primary-50/70 p-4 dark:bg-primary/10">
              <button
                type="button"
                onClick={handleCreateTracked}
                disabled={!destinationKey || trackedActionPending}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-50"
              >
                {trackedActionPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <BarChart3 className="h-4 w-4" />
                )}
                {effectiveTrackedStatus === "activating"
                  ? trackedDestinationChanged
                    ? "Updating destination"
                    : "Creating tracked QR code"
                  : trackedDestinationChanged
                    ? "Update tracked destination"
                    : "Create tracked QR code"}
              </button>
              <p className="mt-2 text-xs leading-5 text-gray-600 dark:text-gray-300">
                {trackedDestinationChanged
                  ? "The active code still opens the previous destination. Update it before you share this code."
                  : "This activates the reserved link and saves the current design in My QR Codes."}
              </p>
            </div>
          )}

          {/* Download buttons */}
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              Download
            </label>
            {showSignInPrompt ? (
              <NextLink
                href={signInHref}
                onClick={rememberDraft}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-white shadow-sm transition-all hover:bg-primary-dark"
              >
                <LogIn className="h-4 w-4" />
                Sign in to Create a Tracked QR Code
              </NextLink>
            ) : needsLoginForType ? (
              <NextLink
                href={signInHref}
                onClick={rememberDraft}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-white shadow-sm transition-all hover:bg-primary-dark"
              >
                <LogIn className="h-4 w-4" />
                Sign in to Download
              </NextLink>
            ) : (
              <>
              <div className="grid grid-cols-3 gap-2.5">
                {([
                  {
                    format: "png" as const,
                    label: "PNG",
                    sub: "Best for sharing",
                    icon: FileImage,
                    locked: false,
                    bg: "bg-amber-600/20 hover:bg-amber-600/30 dark:bg-amber-500/15 dark:hover:bg-amber-500/25",
                    activeBg: "bg-amber-600/30 dark:bg-amber-500/25",
                  },
                  {
                    format: "svg" as const,
                    label: "SVG",
                    sub: "Best for design",
                    icon: FileCode2,
                    locked: needsLoginForFormat,
                    bg: "bg-emerald-600/20 hover:bg-emerald-600/30 dark:bg-emerald-500/15 dark:hover:bg-emerald-500/25",
                    activeBg: "bg-emerald-600/30 dark:bg-emerald-500/25",
                  },
                  {
                    format: "pdf" as const,
                    label: "PDF",
                    sub: "Print",
                    icon: FileText,
                    locked: needsLoginForFormat,
                    bg: "bg-rose-600/20 hover:bg-rose-600/30 dark:bg-rose-500/15 dark:hover:bg-rose-500/25",
                    activeBg: "bg-rose-600/30 dark:bg-rose-500/25",
                  },
                ] as const).map(({ format, label, sub, icon: Icon, locked, bg, activeBg }) => {
                  const isActive = downloadingFormat === format;
                  const isDisabled =
                    !content ||
                    !!downloadingFormat ||
                    (!isDirect && !trackedDownloadReady);

                  if (locked) {
                    return (
                      <NextLink
                        key={format}
                        href={signInHref}
                        onClick={rememberDraft}
                        title={`Sign in to download ${label}`}
                        className="group flex flex-col items-center gap-2 rounded-xl bg-gray-200 px-4 py-4 text-center transition-all hover:bg-gray-300 dark:bg-gray-800 dark:hover:bg-gray-700"
                      >
                        <Lock className="h-5 w-5 text-gray-500 dark:text-gray-400" />
                        <div>
                          <div className="text-sm font-semibold text-gray-500 dark:text-gray-400">{label}</div>
                          <div className="text-[11px] text-gray-500 dark:text-gray-400">{sub}</div>
                        </div>
                      </NextLink>
                    );
                  }

                  return (
                    <button
                      key={format}
                      type="button"
                      onClick={() => handleDownload(format)}
                      disabled={isDisabled}
                      className={cn(
                        "group flex flex-col items-center gap-2 rounded-xl px-4 py-4 text-center shadow-sm transition-all duration-200",
                        "disabled:cursor-not-allowed disabled:opacity-40",
                        !isDisabled && "active:scale-[0.97] hover:shadow-md",
                        isActive ? activeBg : bg
                      )}
                    >
                      {isActive ? (
                        <Loader2 className="h-5 w-5 animate-spin text-gray-700 dark:text-gray-200" />
                      ) : (
                        <Icon className="h-5 w-5 text-gray-700 dark:text-gray-200" />
                      )}
                      <div>
                        <div className="text-sm font-semibold text-gray-700 dark:text-gray-200">{label}</div>
                        <div className="text-[11px] text-gray-500 dark:text-gray-400">{sub}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
              {/* The slot is always rendered, so the line that appears after a
                  download moves no content, and screen readers announce it.
                  While an error shows, the slot is empty and has no height,
                  but it stays displayed: a live region with display: none
                  leaves the accessibility tree, and then its next text is
                  not announced. */}
              <p
                aria-live="polite"
                className={cn(
                  "mt-3 flex min-h-5 items-center gap-2 text-sm text-gray-600 dark:text-gray-300",
                  error && "mt-0 min-h-0",
                )}
              >
                {hasDownloaded && !error && (
                  <>
                    <Star className="h-4 w-4 shrink-0 text-gray-500 dark:text-gray-400" aria-hidden="true" />
                    <span>
                      Like QR Anvil?{" "}
                      <a
                        href={GITHUB_REPOSITORY_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-gray-900 underline underline-offset-4 hover:text-primary-dark dark:text-white dark:hover:text-gray-200"
                      >
                        Star it on GitHub
                        <span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    </span>
                  </>
                )}
              </p>
              </>
            )}
            {error && (
              <p
                role="alert"
                className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950 dark:text-red-400"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </p>
            )}
          </div>
        </div>

        {/* Right: Preview */}
        <div className="flex items-center justify-center">
          <div className="flex max-w-full flex-col items-center gap-3">
            {!isDirect && isSignedIn && destinationKey && (
              <div
                aria-live="polite"
                className={cn(
                  "flex w-full max-w-xs items-start gap-2 rounded-xl border px-3 py-2 text-xs",
                  effectiveTrackedStatus === "active"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300"
                    : effectiveTrackedStatus === "destination-changed"
                      ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300"
                      : "border-primary/20 bg-primary-50/70 text-gray-700 dark:bg-primary/10 dark:text-gray-300",
                )}
              >
                {effectiveTrackedStatus === "active" ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                ) : effectiveTrackedStatus === "destination-changed" ? (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                ) : effectiveTrackedStatus === "ready" ? (
                  <Clock3 className="mt-0.5 h-4 w-4 shrink-0" />
                ) : effectiveTrackedStatus === "error" ? (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                ) : (
                  <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin" />
                )}
                <span>
                  {effectiveTrackedStatus === "active" ? (
                    <>
                      <strong>Tracked QR code active.</strong>{" "}
                      {designSaveState === "saving"
                        ? "Saving the design..."
                        : designSaveState === "error"
                          ? "The design could not be saved."
                          : "Saved in My QR Codes."}{" "}
                      <NextLink
                        href={`/dashboard/qr-codes/${activeQRCodeId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 font-semibold underline hover:no-underline"
                      >
                        View
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </NextLink>
                    </>
                  ) : effectiveTrackedStatus === "destination-changed" ? (
                    <>
                      <strong>Destination changed.</strong> Update the active link before you download it.
                    </>
                  ) : effectiveTrackedStatus === "ready" ? (
                    <>
                      <strong>Tracked preview ready.</strong>{" "}
                      {reservationExpiry ? `Reserved until ${reservationExpiry}.` : "The link is reserved for one hour."}
                    </>
                  ) : effectiveTrackedStatus === "error" ? (
                    <strong>The Tracked preview is not ready.</strong>
                  ) : (
                    <strong>Preparing the real Tracked preview...</strong>
                  )}
                </span>
              </div>
            )}

            {!isDirect && (!isSignedIn || !destinationKey || !qrData) ? (
              <div
                className="flex items-center justify-center rounded-2xl border-2 border-dashed border-gray-300 bg-gray-50 p-6 text-center dark:border-gray-700 dark:bg-gray-800/50"
                style={{
                  width: (compact ? 200 : 280) + 32,
                  height: (compact ? 200 : 280) + 32,
                }}
              >
                <p className="max-w-48 text-sm text-gray-500 dark:text-gray-400">
                  {!isSignedIn
                    ? "Sign in to prepare a real Tracked preview."
                    : !destinationKey
                      ? "Enter a full web address to prepare the Tracked preview."
                      : effectiveTrackedStatus === "error"
                        ? "Retry with the Create tracked QR code button."
                        : "Preparing the real Tracked preview..."}
                </p>
              </div>
            ) : (
              <QRPreview
                value={qrData}
                size={compact ? 200 : 280}
                fgColor={fgColor}
                bgColor={effectiveBgColor}
                level={errorCorrection}
                dotType={dotType}
                cornerSquareType={cornerSquareType}
                cornerDotType={cornerDotType}
                logoImage={logoPreviewImage}
                logoSize={logoSize}
                logoMargin={logoMargin}
                logoOverscan={logoOverscan}
              />
            )}
          </div>
        </div>
      </div>
    </>
  );
}
