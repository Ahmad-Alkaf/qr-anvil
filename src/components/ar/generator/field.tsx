import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface FieldProps {
  id: string;
  label: string;
  hint?: ReactNode;
  /** Replaces the hint. */
  error?: ReactNode;
  children: ReactNode;
}

/** The label, the control, and one line below it. Give the control the props
 * of `getFieldProps`, so that a screen reader reads the line with it. */
export function Field({ id, label, hint, error, children }: FieldProps) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-gray-200">
        {label}
      </label>
      {children}
      {/* Always rendered, so a screen reader reads a new error. */}
      <p
        id={`${id}-note`}
        aria-live="polite"
        className={cn(
          "text-sm leading-6",
          (error || hint) && "mt-1.5",
          error ? "text-red-400" : "text-gray-400",
        )}
      >
        {error || hint}
      </p>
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
