import { MAX_COPIES, type BulkWork } from "@/lib/bulk/draft";
import { getSheetForPaper, SHEETS, type Paper, type Sheet } from "@/lib/bulk/sheet";
import type { BulkText } from "@/lib/bulk/text";
import { cn } from "@/lib/utils";
import { checkboxClass, inputClass, labelClass } from "./styles";

interface SheetFieldsProps {
  text: BulkText;
  sheet: Sheet;
  copies: number;
  hasNames: boolean;
  /** A code is too small for some phones. */
  hasSmallCode: boolean;
  onChange: (changes: Partial<BulkWork>) => void;
}

export function SheetFields({
  text,
  sheet,
  copies,
  hasNames,
  hasSmallCode,
  onChange,
}: SheetFieldsProps) {
  const t = text.sheet;
  const sheets = SHEETS.filter(({ paper }) => paper === sheet.paper);
  const getOption = (option: Sheet) => (
    <option key={option.id} value={option.id}>
      {t.layoutOption(option, option.columns * option.rows)}
    </option>
  );
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-[8rem_1fr]">
        <div>
          <label htmlFor="bulk-paper" className={labelClass}>
            {t.paper}
          </label>
          <select
            id="bulk-paper"
            value={sheet.paper}
            onChange={(event) =>
              onChange({ sheetId: getSheetForPaper(sheet, event.target.value as Paper).id })
            }
            className={inputClass}
          >
            <option value="a4">{t.a4}</option>
            <option value="letter">{t.letter}</option>
          </select>
        </div>
        <div className="min-w-0">
          <label htmlFor="bulk-layout" className={labelClass}>
            {t.layout}
          </label>
          <select
            id="bulk-layout"
            value={sheet.id}
            onChange={(event) => onChange({ sheetId: event.target.value })}
            className={inputClass}
          >
            <optgroup label={t.plainGroup}>
              {sheets.filter(({ isSticker }) => !isSticker).map(getOption)}
            </optgroup>
            <optgroup label={t.stickerGroup}>
              {sheets.filter(({ isSticker }) => isSticker).map(getOption)}
            </optgroup>
          </select>
        </div>
      </div>
      {sheet.isSticker && <p className="text-sm leading-6 text-gray-300">{t.stickerHelp}</p>}
      <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
        <div className="flex items-center gap-3">
          <label htmlFor="bulk-copies" className="text-sm font-medium text-gray-200">
            {t.copies}
          </label>
          <CopiesField copies={copies} onChange={(value) => onChange({ copies: value })} />
        </div>
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-gray-200">
          <input
            type="checkbox"
            checked={hasNames}
            onChange={(event) => onChange({ hasNames: event.target.checked })}
            className={checkboxClass}
          />
          {t.names}
        </label>
      </div>
      <p role="status" className={hasSmallCode ? "text-sm leading-6 text-amber-300" : "hidden"}>
        {hasSmallCode && t.tooSmall}
      </p>
    </div>
  );
}

/** A select and not a number field: it has no wrong value, and it is easy to
 * use on a phone. */
function CopiesField({ copies, onChange }: { copies: number; onChange: (copies: number) => void }) {
  return (
    <select
      id="bulk-copies"
      value={copies}
      onChange={(event) => onChange(Number(event.target.value))}
      className={cn(inputClass, "w-24")}
    >
      {Array.from({ length: MAX_COPIES }, (_, index) => (
        <option key={index} value={index + 1}>
          {index + 1}
        </option>
      ))}
    </select>
  );
}
