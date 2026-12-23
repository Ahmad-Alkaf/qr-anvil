import {
  ChevronDown,
  Circle,
  Diamond,
  Gem,
  Palette,
  RectangleHorizontal,
  Sparkles,
  Square,
} from "lucide-react";
import { useState } from "react";
import { getBackground } from "@/lib/ar/api";
import { getColorProblem } from "@/lib/ar/colors";
import type { Design, GeneratorWork } from "@/lib/ar/draft";
import { COLOR_PROBLEM_TEXT } from "@/lib/ar/messages";
import type { PreparedLogo } from "@/lib/logo-image";
import type { QRCornerDotType, QRCornerSquareType, QRDotType } from "@/lib/qr";
import type { ErrorCorrection } from "@/lib/qr-export";
import { cn } from "@/lib/utils";
import { inputClass } from "../styles";
import { ColorField } from "./color-field";
import { Field, getFieldProps } from "./field";
import { LogoField } from "./logo-field";
import { RadioTiles, type RadioTile } from "./radio-tiles";

const DOT_TILES: readonly RadioTile<QRDotType>[] = [
  { value: "square", label: "مربعات", icon: Square },
  { value: "dots", label: "نقاط", icon: Circle },
  { value: "rounded", label: "مستدير", icon: RectangleHorizontal },
  { value: "extra-rounded", label: "ناعم", icon: Gem },
  { value: "classy", label: "أنيق", icon: Diamond },
  { value: "classy-rounded", label: "زخرفي", icon: Sparkles },
];

const CORNER_SQUARE_TILES: readonly RadioTile<QRCornerSquareType>[] = [
  { value: "square", label: "مربع" },
  { value: "dot", label: "دائرة" },
  { value: "extra-rounded", label: "مستدير" },
];

const CORNER_DOT_TILES: readonly RadioTile<QRCornerDotType>[] = [
  { value: "square", label: "مربع" },
  { value: "dot", label: "دائرة" },
];

const LEVEL_NAMES: Record<ErrorCorrection, string> = {
  L: "منخفضة (7%)",
  M: "متوسطة (15%)، مناسبة لأغلب الاستخدامات",
  Q: "عالية (25%)",
  H: "الأعلى (30%)",
};

interface DesignPanelProps {
  design: Design;
  logo: GeneratorWork["logo"];
  onChange: (changes: Partial<Design>) => void;
  onLogoChange: (logo: (PreparedLogo & { name: string }) | null) => void;
}

/** Closed on a phone, where the download must stay near. Always open on a
 * wide screen. */
export function DesignPanel({ design, logo, onChange, onLogoChange }: DesignPanelProps) {
  const [isOpen, setIsOpen] = useState(false);
  const colorProblem = getColorProblem(design.foreground, getBackground(design));
  return (
    <div data-open={isOpen} className="max-lg:order-2">
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls="ar-design"
        onClick={() => setIsOpen(!isOpen)}
        className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-gray-700 px-4 py-2 text-start text-base font-medium text-gray-200 hover:border-gray-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-light lg:hidden"
      >
        <Palette className="h-5 w-5 text-primary" aria-hidden="true" />
        <span className="flex-1">الألوان والشكل والشعار</span>
        <ChevronDown
          className={cn("h-5 w-5 transition-transform", isOpen && "rotate-180")}
          aria-hidden="true"
        />
      </button>
      <div id="ar-design" className={cn("space-y-5 max-lg:pt-4", !isOpen && "max-lg:hidden")}>
        <h3 className="text-base font-semibold text-white max-lg:hidden">
          الألوان والشكل والشعار
        </h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <ColorField
            id="ar-foreground"
            label="لون الرسم"
            value={design.foreground}
            onChange={(foreground) => onChange({ foreground })}
          />
          <ColorField
            id="ar-background"
            label="لون الخلفية"
            value={design.background}
            onChange={(background) => onChange({ background })}
            disabled={design.isTransparent}
          />
        </div>
        <label className="flex min-h-11 items-center gap-3 text-sm text-gray-200">
          <input
            type="checkbox"
            checked={design.isTransparent}
            onChange={(event) => onChange({ isTransparent: event.target.checked })}
            className="h-5 w-5 accent-primary-600"
          />
          خلفية شفافة (ضع الباركود على سطح فاتح)
        </label>
        <p
          role="status"
          className={cn("text-sm leading-6 text-amber-300", !colorProblem && "sr-only")}
        >
          {colorProblem && COLOR_PROBLEM_TEXT[colorProblem]}
        </p>
        <LogoField
          design={design}
          logo={logo}
          onDesignChange={onChange}
          onLogoChange={onLogoChange}
        />
        <RadioTiles
          name="ar-dot-type"
          legend="شكل النقاط"
          options={DOT_TILES}
          value={design.dotType}
          onChange={(dotType) => onChange({ dotType })}
          className="grid-cols-3"
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <RadioTiles
            name="ar-corner-square"
            legend="إطار الزوايا"
            options={CORNER_SQUARE_TILES}
            value={design.cornerSquareType}
            onChange={(cornerSquareType) => onChange({ cornerSquareType })}
            className="grid-cols-3"
          />
          <RadioTiles
            name="ar-corner-dot"
            legend="مركز الزوايا"
            options={CORNER_DOT_TILES}
            value={design.cornerDotType}
            onChange={(cornerDotType) => onChange({ cornerDotType })}
            className="grid-cols-2"
          />
        </div>
        <Field
          id="ar-level"
          label="مقاومة التلف"
          hint={
            logo
              ? "الشعار يغطي جزءًا من الباركود، لذلك نستخدم أعلى مستوى."
              : "المستوى الأعلى يساعد على المسح إن اتّسخ الباركود أو انخدش، لكن نقاطه تكون أصغر."
          }
        >
          <select
            {...getFieldProps("ar-level")}
            value={design.errorCorrection}
            disabled={!!logo}
            onChange={(event) =>
              onChange({ errorCorrection: event.target.value as ErrorCorrection })
            }
            className={cn(inputClass, "disabled:cursor-not-allowed disabled:opacity-60")}
          >
            {Object.entries(LEVEL_NAMES).map(([level, name]) => (
              <option key={level} value={level}>
                {name}
              </option>
            ))}
          </select>
        </Field>
      </div>
    </div>
  );
}
