import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface FieldProps {
  id: string;
  label: string;
  /** Can change at each letter, so a screen reader reads it only with the field. */
  hint?: ReactNode;
  /** Replaces the hint, and a screen reader reads it at once. */
  notice?: ReactNode;
  /** The same for a value that the user must correct. */
  error?: ReactNode;
  children: ReactNode;
}

/** The label, the control, and one line below it. Give the control the props
 * of `getFieldProps`, so that a screen reader reads the line with it. */
export function Field({ id, label, hint, notice, error, children }: FieldProps) {
  const message = error || notice;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-gray-200">
        {label}
      </label>
      {children}
      <div id={`${id}-note`} className="text-sm leading-6 text-gray-400">
        {/* Always rendered, so a screen reader reads a new message. */}
        <p
          aria-live="polite"
          className={cn(message && "mt-1.5", error && "text-red-400")}
        >
          {message}
        </p>
        {!message && hint && <p className="mt-1.5">{hint}</p>}
      </div>
    </div>
  );
}

export function getFieldProps(id: string, error?: ReactNode) {
  return {
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": `${id}-note`,
  };
}
