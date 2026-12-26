import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import type { SameName } from "@/lib/bulk/editable-codes";
import { getReadableContent, type SameNameChoice } from "@/lib/bulk/list";
import type { BulkText } from "@/lib/bulk/text";
import { linkClass } from "./styles";

interface SameNamesProps {
  text: BulkText;
  rows: readonly SameName[];
  onChoose: (choice: SameNameChoice) => void;
}

/** The rows that show at once. */
const MAX_SHOWN = 3;
const CHOICES: readonly SameNameChoice[] = ["present", "new"];

/** Asks which codes the rows get when the account has codes with their names,
 * and other links. A new code does not change the labels that are printed. */
export function SameNames({ text, rows, onChoose }: SameNamesProps) {
  const t = text.editable.sameNames;
  const isUndecided = rows.some(({ choice }) => !choice);
  return (
    <fieldset className="rounded-xl border-2 border-amber-400/60 p-4">
      <legend className="sr-only">{t.title(rows.length)}</legend>
      <p className="flex items-start gap-2 text-base font-semibold text-white" aria-hidden="true">
        <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
        {t.title(rows.length)}
      </p>
      <ul className="mt-3 divide-y divide-gray-800 rounded-xl border border-gray-800">
        {rows.slice(0, MAX_SHOWN).map(({ row, present, count }) => (
          <li key={row.key} className="px-4 py-2.5 wrap-anywhere">
            <p className="font-medium text-white">
              <bdi>{row.name}</bdi>
            </p>
            <p>
              {t.inList} <bdi dir="ltr">{getReadableContent(row)}</bdi>
            </p>
            <p>
              {t.inAccount} <bdi dir="ltr">{getReadableContent(present)}</bdi>
            </p>
            {count > 1 && <p className="text-amber-300">{t.newest(count)}</p>}
          </li>
        ))}
      </ul>
      {rows.length > MAX_SHOWN && (
        <p className="mt-2 text-gray-400">{t.more(rows.length - MAX_SHOWN)}</p>
      )}
      <div className="mt-3 space-y-2">
        {CHOICES.map((choice) => (
          <label
            key={choice}
            className="flex cursor-pointer items-start gap-3 rounded-xl border-2 border-gray-700 px-4 py-3 transition-colors hover:border-gray-500 has-[:checked]:border-primary-light has-[:checked]:bg-primary/10 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary-light"
          >
            <input
              type="radio"
              name="bulk-same-names"
              checked={rows.every((item) => item.choice === choice)}
              onChange={() => onChoose(choice)}
              className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-primary outline-none"
            />
            <span className="min-w-0">
              <span className="block text-base font-medium text-white">
                {t.choices[choice].label}
              </span>
              <span className="block">{t.choices[choice].help}</span>
            </span>
          </label>
        ))}
      </div>
      {isUndecided && <p className="mt-3 text-amber-300">{t.undecided}</p>}
      <p className="mt-3">
        <Link href={text.codesPath} className={linkClass}>
          {t.dashboard}
        </Link>
        .
      </p>
    </fieldset>
  );
}
