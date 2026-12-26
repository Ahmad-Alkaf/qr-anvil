import { useRef, useState } from "react";
import { countContents, getReadableContent, type ListRow } from "@/lib/bulk/list";
import { keepNumberOrder } from "@/lib/bulk/name-text";
import type { BulkText } from "@/lib/bulk/text";
import { cn } from "@/lib/utils";
import { secondaryButtonClass } from "./styles";

export type RowState = "ready" | "waiting" | "undecided" | "refused" | "normal";

export interface RowCode {
  state: RowState;
  /** The row with the link that its code opens. */
  opened: ListRow;
}

interface CodeRowsProps {
  text: BulkText;
  rows: readonly ListRow[];
  /** The code of each row, or null when all codes are normal ones. */
  getCode: ((row: ListRow) => RowCode) | null;
}

const FIRST_ROWS = 5;

const STATE_CLASS: Record<RowState, string> = {
  ready: "bg-emerald-500/15 text-emerald-300",
  waiting: "bg-amber-500/15 text-amber-300",
  undecided: "bg-amber-500/15 text-amber-300",
  refused: "bg-red-500/15 text-red-300",
  normal: "bg-gray-700/60 text-gray-300",
};

/** The name and the content of each code, so that the user can check them
 * before the print. */
export function CodeRows({ text, rows, getCode }: CodeRowsProps) {
  const t = text.rows;
  const [isOpen, setIsOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  if (rows.length === 0) return null;

  const toggle = () => {
    setIsOpen(!isOpen);
    // The list becomes much shorter, so the button leaves the window.
    if (isOpen) {
      requestAnimationFrame(() => buttonRef.current?.scrollIntoView({ block: "nearest" }));
    }
  };

  // A text next to links is not usual, so it has a label.
  const { links } = countContents(rows);
  const shown = isOpen ? rows : rows.slice(0, FIRST_ROWS);
  return (
    <div className="mt-5">
      <h3 id="bulk-rows-title" className="text-sm font-medium text-gray-200">
        {t.title} ({rows.length})
      </h3>
      <ol
        id="bulk-rows"
        aria-labelledby="bulk-rows-title"
        className="mt-2 divide-y divide-gray-800 rounded-xl border border-gray-800"
      >
        {shown.map((row) => {
          const { state, opened } = getCode?.(row) ?? { state: null, opened: row };
          return (
            <li
              key={row.key}
              className="flex items-start justify-between gap-3 px-4 py-2.5 text-sm leading-6 [contain-intrinsic-size:auto_4.25rem] [content-visibility:auto]"
            >
              <div className="min-w-0">
                <p className="font-medium text-white wrap-anywhere">
                  {row.name ? (
                    <bdi>{keepNumberOrder(row.name)}</bdi>
                  ) : (
                    <span className="font-normal text-gray-400">{t.noName}</span>
                  )}
                </p>
                <p className="text-gray-300 wrap-anywhere">
                  <bdi dir={row.isLink ? "ltr" : "auto"}>{getReadableContent(opened)}</bdi>
                </p>
              </div>
              {!state && !row.isLink && links > 0 && (
                <span
                  className={cn(
                    "mt-0.5 shrink-0 rounded-full px-2.5 text-xs font-medium leading-6",
                    STATE_CLASS.normal,
                  )}
                >
                  {t.text}
                </span>
              )}
              {state && (
                <span
                  className={cn(
                    "mt-0.5 shrink-0 rounded-full px-2.5 text-xs font-medium leading-6",
                    STATE_CLASS[state],
                  )}
                >
                  {t[state]}
                </span>
              )}
            </li>
          );
        })}
      </ol>
      {rows.length > FIRST_ROWS && (
        <button
          ref={buttonRef}
          type="button"
          aria-expanded={isOpen}
          aria-controls="bulk-rows"
          onClick={toggle}
          className={cn(secondaryButtonClass, "mt-2 w-full")}
        >
          {isOpen ? t.showLess : t.showAll(rows.length)}
        </button>
      )}
    </div>
  );
}
