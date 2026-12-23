import { useState } from "react";
import { parseHexColor } from "@/lib/ar/colors";
import { cn } from "@/lib/utils";
import { inputClass } from "../styles";

interface ColorFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (color: string) => void;
  disabled?: boolean;
}

/** A color picker, and a text field for a brand color. The text can be
 * incomplete while the user types; only a full color changes the code. */
export function ColorField({ id, label, value, onChange, disabled }: ColorFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div role="group" aria-label={label} className={cn(disabled && "opacity-40")}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-gray-200">
        {label}
      </label>
      <div className="flex items-center gap-2" dir="ltr">
        <input
          id={id}
          type="color"
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          className="h-12 w-14 shrink-0 cursor-pointer rounded-xl border border-gray-700 bg-gray-800 p-1 disabled:cursor-not-allowed"
        />
        <input
          type="text"
          aria-label={`رمز ${label}`}
          value={draft ?? value}
          disabled={disabled}
          maxLength={7}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => {
            setDraft(event.target.value);
            const color = parseHexColor(event.target.value);
            if (color) onChange(color);
          }}
          onBlur={() => setDraft(null)}
          className={cn(inputClass, "min-w-0 uppercase disabled:cursor-not-allowed")}
        />
      </div>
    </div>
  );
}
