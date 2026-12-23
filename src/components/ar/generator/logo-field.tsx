import { ImagePlus, Loader2, X } from "lucide-react";
import { useRef, useState } from "react";
import type { Design } from "@/lib/ar/draft";
import { LOGO_PROBLEM_TEXT } from "@/lib/ar/messages";
import { LogoError, prepareLogo, type PreparedLogo } from "@/lib/logo-image";
import {
  DEFAULT_LOGO_SIZE,
  LOGO_MARGIN_MAX,
  LOGO_MARGIN_MIN,
  LOGO_OVERSCAN_MAX,
  LOGO_OVERSCAN_MIN,
  LOGO_SIZE_MAX,
  LOGO_SIZE_MIN,
} from "@/lib/qr";
import { secondaryButtonClass } from "../styles";

interface LogoFieldProps {
  design: Design;
  logo: { name: string; image: string } | null;
  onDesignChange: (changes: Partial<Design>) => void;
  onLogoChange: (logo: (PreparedLogo & { name: string }) | null) => void;
}

const SLIDERS = [
  {
    field: "logoSize",
    label: "حجم الشعار",
    min: LOGO_SIZE_MIN,
    max: LOGO_SIZE_MAX,
    step: 0.01,
  },
  {
    field: "logoMargin",
    label: "الفراغ حول الشعار",
    min: LOGO_MARGIN_MIN,
    max: LOGO_MARGIN_MAX,
    step: 0.001,
  },
  {
    field: "logoOverscan",
    label: "تقريب الشعار",
    min: LOGO_OVERSCAN_MIN,
    max: LOGO_OVERSCAN_MAX,
    step: 0.01,
  },
] as const;

export function LogoField({ design, logo, onDesignChange, onLogoChange }: LogoFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPreparing, setIsPreparing] = useState(false);

  async function handleFile(event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setError(null);
    setIsPreparing(true);
    try {
      onLogoChange({ ...(await prepareLogo(file)), name: file.name });
    } catch (logoError) {
      setError(
        LOGO_PROBLEM_TEXT[logoError instanceof LogoError ? logoError.problem : "unreadable"],
      );
    } finally {
      setIsPreparing(false);
      // The same file can be chosen again after it is removed.
      input.value = "";
    }
  }

  const choose = () => inputRef.current?.click();
  const icon = isPreparing ? (
    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
  ) : (
    <ImagePlus className="h-4 w-4" aria-hidden="true" />
  );

  return (
    <div role="group" aria-labelledby="ar-logo-label">
      <p id="ar-logo-label" className="mb-1.5 text-sm font-medium text-gray-200">
        الشعار في الوسط (اختياري)
      </p>
      <input
        ref={inputRef}
        type="file"
        accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
        onChange={handleFile}
        className="hidden"
        aria-label="ملف الشعار"
      />
      {logo ? (
        <div className="space-y-4 rounded-xl border border-gray-700 p-3">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- a data: URL */}
            <img
              src={logo.image}
              alt=""
              className="h-11 w-11 shrink-0 rounded-lg bg-white object-contain"
            />
            <bdi className="min-w-0 flex-1 truncate text-sm text-gray-200">{logo.name}</bdi>
            <button
              type="button"
              onClick={choose}
              disabled={isPreparing}
              className={secondaryButtonClass}
            >
              {icon}
              تغيير
            </button>
            <button
              type="button"
              onClick={() => onLogoChange(null)}
              aria-label="حذف الشعار"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-gray-400 hover:bg-gray-800 hover:text-red-400 focus-visible:outline-2 focus-visible:outline-primary-light"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
          {SLIDERS.map(({ field, label, min, max, step }) => (
            <label key={field} className="block text-sm text-gray-300">
              {label}
              <input
                type="range"
                min={min}
                max={max}
                step={step}
                value={design[field]}
                aria-valuetext={`${Math.round(((design[field] - min) / (max - min)) * 100)}%`}
                onChange={(event) => onDesignChange({ [field]: Number(event.target.value) })}
                className="mt-1 h-8 w-full cursor-pointer accent-primary-600"
              />
            </label>
          ))}
          {design.logoSize > DEFAULT_LOGO_SIZE && (
            <p role="status" className="text-sm leading-6 text-amber-300">
              الشعار الكبير قد يصعّب المسح. جرّب الباركود قبل استخدامه.
            </p>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={choose}
          disabled={isPreparing}
          className="flex min-h-14 w-full items-center gap-3 rounded-xl border-2 border-dashed border-gray-700 px-4 py-3 text-start text-sm text-gray-200 transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-light"
        >
          {icon}
          <span>
            أضف شعارك
            <span className="block text-gray-400">
              صورة <bdi>PNG</bdi> أو <bdi>JPG</bdi> أو <bdi>WebP</bdi> حتى 5 ميغابايت
            </span>
          </span>
        </button>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
