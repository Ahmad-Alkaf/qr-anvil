import { ImagePlus, Loader2, X } from "lucide-react";
import { useRef, useState } from "react";
import { getColorProblem, getContrast, parseHexColor } from "@/lib/ar/colors";
import type { BulkWork } from "@/lib/bulk/draft";
import { MIN_READABLE_CONTRAST } from "@/lib/bulk/draw-code";
import type { BulkText } from "@/lib/bulk/text";
import { LogoError, prepareListLogo, type LogoProblem } from "@/lib/logo-image";
import { cn } from "@/lib/utils";
import { inputClass, labelClass, secondaryButtonClass } from "./styles";

type Logo = BulkWork["logo"];

/** Prepares the logo for all codes. A logo that the user removed in that time
 * does not come back. */
export function useListLogo(onChange: (logo: Logo) => void) {
  const [isPreparing, setIsPreparing] = useState(false);
  const [problem, setProblem] = useState<LogoProblem | null>(null);
  const lastChoice = useRef(0);

  const choose = async (file: File) => {
    const choice = ++lastChoice.current;
    setProblem(null);
    setIsPreparing(true);
    try {
      const logo = await prepareListLogo(file);
      if (choice !== lastChoice.current) return;
      onChange({ name: file.name, ...logo });
    } catch (error) {
      if (choice !== lastChoice.current) return;
      setProblem(error instanceof LogoError ? error.problem : "unreadable");
    }
    setIsPreparing(false);
  };

  /** A logo that is not ready does not come any more. */
  const stop = () => {
    lastChoice.current++;
    setIsPreparing(false);
    setProblem(null);
  };

  const remove = () => {
    stop();
    onChange(null);
  };

  return { isPreparing, problem, choose, remove, stop };
}

interface DesignFieldsProps {
  text: BulkText;
  color: string;
  logo: Logo;
  logoFile: ReturnType<typeof useListLogo>;
  onColorChange: (color: string) => void;
}

export function DesignFields({ text, color, logo, logoFile, onColorChange }: DesignFieldsProps) {
  const t = text.design;
  const isReadable = getContrast(color, "#ffffff") >= MIN_READABLE_CONTRAST;
  const colorProblem = isReadable ? getColorProblem(color, "#ffffff") : "unreadable";
  return (
    <>
      <details className="group rounded-xl border border-gray-800">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2 text-sm font-medium text-gray-200 focus-visible:outline-2 focus-visible:outline-primary-light [&::-webkit-details-marker]:hidden">
          {t.title}
          <span
            aria-hidden="true"
            className="text-xl leading-none text-primary transition-transform group-open:rotate-45"
          >
            +
          </span>
        </summary>
        <div className="grid gap-5 border-t border-gray-800 p-4 sm:grid-cols-2">
          <ColorField text={text} color={color} onChange={onColorChange} />
          <LogoField text={text} logo={logo} file={logoFile} />
        </div>
      </details>
      {/* The box can be closed, but the color stays. */}
      <p role="status" className={colorProblem ? "mt-3 text-sm leading-6 text-amber-300" : "hidden"}>
        {colorProblem && t.colorProblem[colorProblem]}
      </p>
    </>
  );
}

/** A color picker, and a text field for a brand color. The text can be
 * incomplete while the user types; only a full color changes the codes. */
function ColorField({ text, color, onChange }: { text: BulkText; color: string; onChange: (color: string) => void }) {
  const t = text.design;
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div>
      <label htmlFor="bulk-color" className={labelClass}>
        {t.color}
      </label>
      <div className="flex items-center gap-2" dir="ltr">
        <input
          id="bulk-color"
          type="color"
          value={color}
          onChange={(event) => onChange(event.target.value)}
          className="h-12 w-14 shrink-0 cursor-pointer rounded-xl border border-gray-700 bg-gray-800 p-1"
        />
        <input
          type="text"
          aria-label={t.colorCode}
          value={draft ?? color}
          maxLength={7}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => {
            setDraft(event.target.value);
            const next = parseHexColor(event.target.value);
            if (next) onChange(next);
          }}
          onBlur={() => setDraft(null)}
          className={cn(inputClass, "min-w-0 uppercase")}
        />
      </div>
    </div>
  );
}

function LogoField({ text, logo, file }: { text: BulkText; logo: Logo; file: ReturnType<typeof useListLogo> }) {
  const t = text.design;
  const inputRef = useRef<HTMLInputElement>(null);
  const Icon = file.isPreparing ? Loader2 : ImagePlus;
  const icon = <Icon className={cn("h-4 w-4", file.isPreparing && "animate-spin")} aria-hidden="true" />;
  const choose = () => inputRef.current?.click();
  return (
    <div role="group" aria-labelledby="bulk-logo-label">
      <p id="bulk-logo-label" className={labelClass}>
        {t.logo}
      </p>
      <input
        ref={inputRef}
        type="file"
        accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
        aria-label={t.logo}
        onChange={(event) => {
          const input = event.currentTarget;
          const chosen = input.files?.[0];
          if (chosen) void file.choose(chosen);
          // The same file can be chosen again after it is removed.
          input.value = "";
        }}
        className="hidden"
      />
      {logo ? (
        <div className="flex items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- a data: URL */}
          <img
            src={logo.image}
            alt={logo.name}
            className="h-12 w-12 shrink-0 rounded-lg bg-white object-contain p-0.5"
          />
          <button type="button" onClick={choose} className={secondaryButtonClass}>
            {icon}
            {t.changeLogo}
          </button>
          <button
            type="button"
            onClick={file.remove}
            aria-label={t.removeLogo}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-gray-400 hover:bg-gray-800 hover:text-red-400 focus-visible:outline-2 focus-visible:outline-primary-light"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <button type="button" onClick={choose} disabled={file.isPreparing} className={secondaryButtonClass}>
          {icon}
          {file.isPreparing ? t.preparingLogo : t.addLogo}
        </button>
      )}
      <p className="mt-1.5 text-sm leading-6 text-gray-400">{t.logoHelp}</p>
      {file.problem && (
        <p role="alert" className="mt-1 text-sm leading-6 text-red-400">
          {t.logoProblem[file.problem]}
        </p>
      )}
    </div>
  );
}
