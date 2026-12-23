"use client";

import { useEffect, useRef, useState } from "react";
import {
  DEFAULT_LOGO_OVERSCAN,
  DEFAULT_LOGO_MARGIN,
  DEFAULT_LOGO_SIZE,
  type QRDotType,
  type QRCornerSquareType,
  type QRCornerDotType,
} from "@/lib/qr";
import {
  applySmoothLogoSize,
  getLogoOptions,
  getRenderErrorMessage,
  toQRByteString,
  withTimeout,
  type RenderErrorContext,
} from "@/lib/qr-styling-options";
import { beginPreviewFade } from "@/lib/qr-preview-transition";
import { cn } from "@/lib/utils";

export type { QRDotType, QRCornerSquareType, QRCornerDotType };

export interface QRPreviewText {
  /** Shown when there is no content. */
  empty: string;
  describeError: (error: unknown, context: RenderErrorContext) => string;
}

const ENGLISH_TEXT: QRPreviewText = {
  empty: "Enter content to generate a QR code",
  describeError: (error, context) =>
    getRenderErrorMessage(error, context) ?? "The QR code could not be shown.",
};

interface QRPreviewProps {
  value: string;
  size?: number;
  fgColor?: string;
  bgColor?: string;
  level?: "L" | "M" | "Q" | "H";
  dotType?: QRDotType;
  cornerSquareType?: QRCornerSquareType;
  cornerDotType?: QRCornerDotType;
  logoImage?: string | null;
  logoSize?: number;
  logoMargin?: number;
  logoOverscan?: number;
  /** False on pages that cannot change the content, the logo, or the level. */
  editable?: boolean;
  /** Give the same object at each render: a new one renders the code again. */
  text?: QRPreviewText;
}

type QRCodeStylingCtor = typeof import("qr-code-styling").default;

export function QRPreview({
  value,
  size = 256,
  fgColor = "#000000",
  bgColor = "#FFFFFF",
  level = "M",
  dotType = "square",
  cornerSquareType = "square",
  cornerDotType = "square",
  logoImage = null,
  logoSize = DEFAULT_LOGO_SIZE,
  logoMargin = DEFAULT_LOGO_MARGIN,
  logoOverscan = DEFAULT_LOGO_OVERSCAN,
  editable = true,
  text = ENGLISH_TEXT,
}: QRPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [QRStyling, setQRStyling] = useState<QRCodeStylingCtor | null>(null);
  // The message of the last failed render. It stays until the next render
  // ends, so typing in content that is still too long does not make it blink
  // or announce it again.
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    import("qr-code-styling").then((mod) => {
      if (active) setQRStyling(() => mod.default);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    if (!QRStyling || !value) {
      return;
    }

    let cancelled = false;
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const transition = beginPreviewFade(container, reducedMotion);
    const nextFrame = document.createElement("div");
    nextFrame.style.width = `${size}px`;
    nextFrame.style.height = `${size}px`;

    // The constructor runs inside the promise chain: it throws when the
    // content does not fit in one QR code, and that must reach the catch, not
    // break the page.
    void Promise.resolve()
      .then(() => {
        if (cancelled) return;
        const qr = new QRStyling({
          width: size,
          height: size,
          type: "svg",
          data: toQRByteString(value),
          margin: 4,
          dotsOptions: { color: fgColor, type: dotType },
          cornersSquareOptions: { color: fgColor, type: cornerSquareType },
          cornersDotOptions: { color: fgColor, type: cornerDotType },
          backgroundOptions: { color: bgColor },
          qrOptions: { errorCorrectionLevel: level },
          ...getLogoOptions(logoImage),
        });
        qr.append(nextFrame);
        return withTimeout(qr.getRawData("svg"));
      })
      .then(() => {
        if (cancelled) return;
        const svg = nextFrame.querySelector("svg");
        if (svg && logoImage) {
          applySmoothLogoSize(svg, {
            logoSize,
            logoMargin,
            logoOverscan,
          });
        }
        transition.commit(nextFrame);
        setFailure(null);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        transition.fail();
        setFailure(
          text.describeError(error, { hasLogo: !!logoImage, level, editable }),
        );
      });

    return () => {
      cancelled = true;
      transition.cancel();
    };
  }, [QRStyling, value, size, fgColor, bgColor, level, dotType, cornerSquareType, cornerDotType, logoImage, logoSize, logoMargin, logoOverscan, editable, text]);

  // Empty content shows the placeholder: forget an old failure, so it does
  // not show again with the next content before that render ends.
  if (!value && failure !== null) setFailure(null);

  if (!value) {
    return (
      <div
        className="flex items-center justify-center rounded-2xl border-2 border-dashed border-gray-300 bg-gray-50 dark:border-gray-700 dark:bg-gray-800/50"
        style={{ width: size, height: size }}
      >
        <p className="px-4 text-center text-sm text-gray-500 dark:text-gray-400">
          {text.empty}
        </p>
      </div>
    );
  }

  return (
    <div
      className="relative inline-flex rounded-2xl p-4 shadow-lg"
      style={{ backgroundColor: bgColor === "transparent" ? "transparent" : bgColor }}
    >
      <div
        ref={containerRef}
        className="relative opacity-100 transition-opacity duration-150 ease-out motion-reduce:transition-none"
        style={{ width: size, height: size }}
      />
      {/* Always rendered: a live region must be in the tree before its text
          changes, or screen readers do not announce the text. */}
      <p
        aria-live="polite"
        className={cn(
          failure
            ? "absolute inset-4 flex items-center justify-center rounded-xl border border-red-200 bg-red-50 px-4 text-center text-sm text-red-700 dark:border-red-800 dark:bg-red-950 dark:text-red-400"
            : "sr-only",
        )}
      >
        {failure}
      </p>
    </div>
  );
}
