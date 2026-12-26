import { Link2, PencilLine } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useRef, useSyncExternalStore, type ReactNode } from "react";
import { useAccount } from "@/components/ar/use-account";
import { getContrast } from "@/lib/ar/colors";
import { getLevel } from "@/lib/bulk/code-files";
import { getMaxBytes, getSquareCount, isWideEnough } from "@/lib/bulk/code-size";
import { MIN_READABLE_CONTRAST, type CodeDesign } from "@/lib/bulk/draw-code";
import type { BulkWork } from "@/lib/bulk/draft";
import { checkEntries, getRowRanges } from "@/lib/bulk/editable-codes";
import type { CodeEntry } from "@/lib/bulk/labels";
import { getKeptChoices } from "@/lib/bulk/list-change";
import { readList, type ListRow, type SameNameChoice } from "@/lib/bulk/list";
import {
  DEFAULT_SHEET_ID,
  getLabelParts,
  getPageCount,
  getSheet,
  getSheetForPaper,
  type Paper,
} from "@/lib/bulk/sheet";
import type { BulkText } from "@/lib/bulk/text";
import { cn } from "@/lib/utils";
import { CodeRows, type RowCode, type RowState } from "./code-rows";
import { DesignFields, useListLogo } from "./design-fields";
import { EditablePanel } from "./editable-panel";
import { FilesPanel } from "./files-panel";
import { ListInput } from "./list-input";
import { ListReport } from "./list-report";
import { SheetFields } from "./sheet-fields";
import { SheetPreview } from "./sheet-preview";
import { cardClass } from "./styles";
import { MODE_ID, useBulkWork } from "./use-bulk-work";
import { useEditableCodes } from "./use-editable-codes";
import { useFiles, type CheckedEntries, type FileKind } from "./use-files";

/** More labels in one file need too much memory on a phone. */
const MAX_LABELS = 3000;

const NO_ROWS: readonly ListRow[] = [];

/** The page puts the element in view, and a screen reader reads it. */
const focusNode = (node: HTMLElement | null) => node?.focus();

const toNormalEntry = (row: ListRow): CodeEntry => ({ row, data: row.content, shortLink: null });

/** Paper of the size "Letter" is usual in North America. */
const getUsualPaper = (): Paper => (/-(?:US|CA|MX)$/i.test(navigator.language) ? "letter" : "a4");
const subscribeToNothing = () => () => {};

/** Makes one named code for each row of a list, on label sheets and as files. */
export function BulkTool({ text }: { text: BulkText }) {
  const account = useAccount();
  const listRef = useRef<HTMLTextAreaElement>(null);
  const files = useFiles(text);
  const logoFile = useListLogo((logo) => update({ logo }));
  const { work, change, isBack, visitNumber, isRemoved } = useBulkWork(account, listRef, () => {
    files.forget();
    logoFile.stop();
  });

  const design = useMemo<CodeDesign>(
    () => ({ color: work.color, logo: work.logo }),
    [work.color, work.logo],
  );
  const level = getLevel(design);
  const listText = useDeferredValue(work.text);
  const list = useMemo(
    () => readList(listText, work.choices, getMaxBytes(level)),
    [listText, work.choices, level],
  );
  const isAsking = list.question !== null && list.question.answer < 0;
  // Without an answer, a code can be wrong.
  const rows = list.rows.length > 0 && !isAsking ? list.rows : NO_ROWS;

  // The rows are above the step, so they must be on the page first.
  const canScroll = isBack && rows.length > 0;
  useEffect(() => {
    if (canScroll) document.getElementById(MODE_ID)?.scrollIntoView({ block: "start" });
  }, [canScroll]);

  const codes = useEditableCodes(account, work.isEditable, rows, work.choices.sameNames);
  const isSignedIn = account.state === "signed-in";
  const editableEntries = isSignedIn && codes.isLoaded ? codes.entries : [];
  const normalEntries = useMemo(() => rows.map(toNormalEntry), [rows]);
  const entries = work.isEditable ? editableEntries : normalEntries;

  const example = useMemo(
    () => readList(text.list.exampleRows).rows.map(toNormalEntry),
    [text.list.exampleRows],
  );
  // Before the short links are made, the preview shows the codes of the links.
  const shownEntries = useStableEntries(
    entries.length > 0 ? entries : rows.length > 0 ? normalEntries : example,
  );

  const paper = useSyncExternalStore(subscribeToNothing, getUsualPaper, () => "a4" as const);
  const sheet = work.sheetId
    ? getSheet(work.sheetId)
    : getSheetForPaper(getSheet(DEFAULT_SHEET_ID), paper);
  const codeWidth = getLabelParts(sheet, work.hasNames, text.isRtl).code.width;
  const hasSmallCode = entries.some(({ data }) => {
    const count = getSquareCount(data, level);
    return count !== null && !isWideEnough(count, codeWidth);
  });
  const labelCount = entries.length * work.copies;

  function update(changes: Partial<BulkWork>) {
    files.forget();
    change(changes);
  }

  const createEditable = async () => {
    files.forget();
    await codes.create(design);
  };

  const chooseSameNames = (choice: SameNameChoice) => {
    const chosen = codes.sameNames.map(({ row }) => [row.key, choice]);
    const sameNames = { ...work.choices.sameNames, ...Object.fromEntries(chosen) };
    update({ choices: { ...work.choices, sameNames } });
  };

  /** The codes for a file. The user can delete a Tracked code on another page,
   * so the page asks the account again. */
  const getEntries = async (): Promise<CheckedEntries> => {
    if (!entries.some(({ shortLink }) => shortLink)) return { entries };
    const account = await codes.load();
    if (!account) return { stop: { cause: "not-checked" } };
    const checked = checkEntries(entries, account.shortLinks);
    return checked.lost.length > 0
      ? { stop: { cause: "lost", rows: getRowRanges(rows, checked.lost) } }
      : { entries: checked.entries };
  };

  const download = (kind: FileKind) => {
    // The page did not read the last change of the list yet.
    if (codes.run || logoFile.isPreparing || listText !== work.text) return;
    if (kind === "zip") void files.makePictures(getEntries, design, work.format);
    else {
      void files.makeSheet(getEntries, design, {
        sheet,
        hasNames: work.hasNames,
        copies: work.copies,
      });
    }
  };

  const getRowState = (row: ListRow): RowState => {
    const has = (group: readonly ListRow[]) => group.includes(row);
    if (has(codes.normal)) return "normal";
    if (has(codes.undecided)) return "undecided";
    if (has(codes.ready)) return "ready";
    return has(codes.refused) ? "refused" : "waiting";
  };

  const getRowCode = (row: ListRow): RowCode => {
    const same = codes.sameNames.find((item) => item.row === row);
    return { state: getRowState(row), opened: same?.choice === "present" ? same.present : row };
  };

  /** Why the list has no codes. */
  const noRows = isAsking
    ? text.files.needAnswer
    : list.wrongRows.length > 0
      ? text.files.noCodes
      : text.files.empty;
  const missing = codes.open.length + codes.refused.length;
  const undecided = codes.undecided.length;
  const isIncomplete = work.isEditable && entries.length > 0 && missing + undecided > 0;
  const isReadable = getContrast(work.color, "#ffffff") >= MIN_READABLE_CONTRAST;
  /** Why the page can make no file. */
  const problem =
    rows.length === 0
      ? noRows
      : entries.length === 0
        ? undecided > 0
          ? text.editable.filesNeedChoice
          : text.editable.filesNeedCodes
        : isReadable
          ? undefined
          : text.files.needColor;
  const hasTooManyLabels = labelCount > MAX_LABELS;

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="min-w-0 space-y-5">
        <Step number={1} title={text.list.label}>
          {isRemoved && (
            <p
              // The user can be at another step when the list goes away.
              ref={focusNode}
              tabIndex={-1}
              className="mb-3 scroll-mt-32 text-sm leading-6 text-amber-300 outline-none"
            >
              {text.list.removed}
            </p>
          )}
          <ListInput
            // The next user must not get the list of the "Undo" button.
            key={visitNumber}
            text={text}
            listRef={listRef}
            value={work.text}
            separator={list.separator}
            onChange={(value, isNewList) =>
              update({
                text: value,
                choices: isNewList ? {} : getKeptChoices(work.choices, work.text, value),
              })
            }
          />
          <ListReport
            text={text}
            list={list}
            choices={work.choices}
            onChoose={(choices) => update({ choices })}
            listRef={listRef}
          />
          <CodeRows
            text={text}
            rows={rows}
            getCode={work.isEditable && isSignedIn && codes.isLoaded ? getRowCode : null}
          />
        </Step>

        <Step number={2} title={text.mode.legend} id={MODE_ID}>
          <ModeTiles
            text={text}
            isEditable={work.isEditable}
            onChange={(isEditable) => update({ isEditable })}
          />
          {work.isEditable && (
            <EditablePanel
              text={text}
              account={account}
              rows={rows}
              noRows={noRows}
              codes={codes}
              canCreate={!logoFile.isPreparing}
              onCreate={() => void createEditable()}
              onChooseSameNames={chooseSameNames}
            />
          )}
        </Step>

        <Step number={3} title={text.sheet.title}>
          <SheetFields
            text={text}
            sheet={sheet}
            copies={work.copies}
            hasNames={work.hasNames}
            hasSmallCode={hasSmallCode}
            onChange={update}
          />
          <div className="mt-4">
            <DesignFields
              text={text}
              color={work.color}
              logo={work.logo}
              logoFile={logoFile}
              onColorChange={(color) => update({ color })}
            />
          </div>
        </Step>
      </div>

      <div className="min-w-0 lg:sticky lg:top-20">
        <Step number={4} title={text.files.title}>
          <div className="mx-auto max-w-72 lg:max-w-60 xl:max-w-64">
            <SheetPreview
              text={text}
              entries={shownEntries}
              isExample={rows.length === 0}
              design={design}
              level={level}
              sheet={sheet}
              hasNames={work.hasNames}
              copies={work.copies}
            />
          </div>
          <FilesPanel
            text={text}
            files={files}
            codeCount={entries.length}
            labelCount={labelCount}
            pageCount={getPageCount(sheet, labelCount)}
            format={work.format}
            problem={{
              all: problem,
              sheet: hasTooManyLabels ? text.files.tooManyLabels(MAX_LABELS) : undefined,
            }}
            isWaiting={logoFile.isPreparing || codes.run !== null}
            onFormatChange={(format) => update({ format })}
            onDownload={download}
          />
          {isIncomplete && (
            <p className="mt-3 text-sm leading-6 text-amber-300">
              {text.editable.filesHaveOnly(entries.length, missing, undecided)}
            </p>
          )}
        </Step>
      </div>
    </div>
  );
}

/** The same array while the codes are the same: the preview draws only after
 * a real change. */
function useStableEntries(entries: readonly CodeEntry[]): readonly CodeEntry[] {
  const key = entries.map(({ row, data }) => `${row.key} ${data}`).join("\n");
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the key has all of the entries
  return useMemo(() => entries, [key]);
}

interface StepProps {
  number: number;
  title: string;
  id?: string;
  children: ReactNode;
}

function Step({ number, title, id, children }: StepProps) {
  return (
    <section id={id} aria-labelledby={`bulk-step-${number}`} className={cn(cardClass, "scroll-mt-20")}>
      <h2
        id={`bulk-step-${number}`}
        className="mb-4 flex items-center gap-3 text-lg font-semibold text-white"
      >
        <span
          aria-hidden="true"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-base"
        >
          {number}
        </span>
        {title}
      </h2>
      {children}
    </section>
  );
}

interface ModeTilesProps {
  text: BulkText;
  isEditable: boolean;
  onChange: (isEditable: boolean) => void;
}

function ModeTiles({ text, isEditable, onChange }: ModeTilesProps) {
  const t = text.mode;
  const options = [
    { value: false, label: t.normal, help: t.normalHelp, icon: Link2 },
    { value: true, label: t.editable, help: t.editableHelp, icon: PencilLine },
  ];
  return (
    <fieldset>
      <legend className="sr-only">{t.legend}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {options.map(({ value, label, help, icon: Icon }) => (
          <label
            key={label}
            className="relative flex cursor-pointer gap-3 rounded-xl border-2 border-gray-700 px-4 py-3 text-sm text-gray-300 transition-colors hover:border-gray-500 has-[:checked]:border-primary-light has-[:checked]:bg-primary/10 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary-light"
          >
            <input
              type="radio"
              name="bulk-mode"
              checked={isEditable === value}
              onChange={() => onChange(value)}
              className="absolute inset-0 cursor-pointer appearance-none rounded-xl outline-none"
            />
            <Icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            <span>
              <span className="block text-base font-medium text-white">{label}</span>
              <span className="mt-0.5 block leading-6">{help}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
