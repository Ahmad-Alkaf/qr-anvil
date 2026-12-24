import type { ComponentType } from "react";
import { cn } from "@/lib/utils";

export interface RadioTile<T extends string> {
  value: T;
  label: string;
  description?: string;
  icon?: ComponentType<{ className?: string }>;
}

interface RadioTilesProps<T extends string> {
  /** The name of the group in the form; it must be unique on the page. */
  name: string;
  legend: string;
  options: readonly RadioTile<T>[];
  value: T;
  onChange: (value: T) => void;
  /** The grid columns. */
  className: string;
}

/** One choice of some, as native radio buttons: the arrow keys work, and a
 * screen reader tells the number of options. */
export function RadioTiles<T extends string>({
  name,
  legend,
  options,
  value,
  onChange,
  className,
}: RadioTilesProps<T>) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-gray-200">{legend}</legend>
      <div className={cn("grid gap-2", className)}>
        {options.map(({ value: option, label, description, icon: Icon }) => (
          <label
            key={option}
            className={cn(
              "relative flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border-2 border-gray-700 px-3 py-2 text-sm font-medium text-gray-300 transition-colors hover:border-gray-500",
              "has-checked:border-primary has-checked:bg-primary/10 has-checked:text-primary",
              "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary-light",
              !description && "justify-center text-center",
            )}
          >
            <input
              type="radio"
              name={name}
              value={option}
              checked={option === value}
              onChange={() => onChange(option)}
              className="absolute inset-0 cursor-pointer appearance-none rounded-xl outline-none"
            />
            {Icon && <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />}
            <span>
              {label}
              {description && (
                <span className="mt-0.5 block text-sm font-normal leading-5 text-gray-400">
                  {description}
                </span>
              )}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
