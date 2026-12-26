import { CheckCircle2, TriangleAlert } from "lucide-react";
import { useRef, type ReactNode, type RefObject } from "react";
import {
  countContents,
  getReadableContent,
  MAX_ROWS,
  type ListChoices,
  type ReadList,
  type RowPlace,
  type WrongRow,
} from "@/lib/bulk/list";
import { keepNumberOrder } from "@/lib/bulk/name-text";
import type { Separator } from "@/lib/bulk/table";
import type { BulkText } from "@/lib/bulk/text";
import { cn } from "@/lib/utils";
import { ListQuestion } from "./list-question";
import { checkboxClass, inputClass, labelClass, secondaryButtonClass } from "./styles";

interface ListReportProps {
  text: BulkText;
  list: ReadList;
  choices: ListChoices;
  onChoose: (choices: ListChoices) => void;
  listRef: RefObject<HTMLTextAreaElement | null>;
}

/** The wrong rows that show at once. */
const MAX_SHOWN = 20;

/** What the page found in the list, and the choices that change it. */
export function ListReport({ text, list, choices, onChoose, listRef }: ListReportProps) {
  const t = text.report;
  const resultRef = useRef<HTMLDivElement>(null);
  const { rows, wrongRows, joinedRows, question, totalCount } = list;
  if (totalCount === 0 && !list.hasHeading) return null;

  const choose = (changes: ListChoices) => onChoose({ ...choices, ...changes });
  // The page left out a row, so the user must see it.
  const isHeadingShown =
    list.hasHeading || list.mayHaveHeading || choices.hasHeading !== undefined;
  const isAsking = question !== null && question.answer < 0;
  const texts = wrongRows.flatMap(({ acceptable }) => (acceptable === undefined ? [] : [acceptable]));
  const headingChoice = (
    <label className="flex cursor-pointer items-start gap-3 py-1 text-sm leading-6 text-gray-200">
      <input
        type="checkbox"
        checked={list.hasHeading}
        onChange={(event) => choose({ hasHeading: event.target.checked })}
        className={checkboxClass}
      />
      <span className="min-w-0">
        {t.hasHeading}
        <RowCells cells={list.firstRow} />
      </span>
    </label>
  );

  // A wrong column shows only in the print, so the user must see the columns.
  const areColumnsShown =
    !isAsking && (list.columns.length > 2 || (list.columns.length === 2 && rows.length > 0));
  const fieldProps = { text, list, choices, choose };
  const ResultIcon = list.sameText === null ? CheckCircle2 : TriangleAlert;

  return (
    <div className="mt-5 space-y-4 border-t border-gray-800 pt-5">
      {question && (
        <ListQuestion
          text={text}
          question={question}
          onAnswer={(answer) => choose({ answer })}
        />
      )}
      <div ref={resultRef} tabIndex={-1} aria-live="polite" className="space-y-1.5 outline-none">
        {isAsking && <p className="sr-only">{text.files.needAnswer}</p>}
        {rows.length > 0 && !isAsking && (
          <p className="flex items-center gap-2 text-lg font-semibold text-white">
            <ResultIcon
              className={cn(
                "h-5 w-5 shrink-0",
                list.sameText === null ? "text-emerald-400" : "text-amber-300",
              )}
              aria-hidden="true"
            />
            {t.codes(countContents(rows))}
          </p>
        )}
        {list.sameText !== null && !isAsking && (
          <p className="text-sm leading-6 text-amber-300 wrap-anywhere">
            {t.sameText(shorten(list.sameText))}
          </p>
        )}
        {wrongRows.length > 0 && !isAsking && (
          <p className="flex items-center gap-2 font-semibold text-amber-300">
            <TriangleAlert className="h-5 w-5 shrink-0" aria-hidden="true" />
            {t.wrongRows(wrongRows.length)}
          </p>
        )}
        {totalCount > MAX_ROWS && (
          <p className="text-sm leading-6 text-amber-300">{t.tooManyRows(totalCount, MAX_ROWS)}</p>
        )}
        {list.sameNameCount > 0 && !isAsking && (
          <p className="text-sm leading-6 text-amber-300">{t.sameName}</p>
        )}
      </div>

      {areColumnsShown && (
        <Columns {...fieldProps}>{!isHeadingShown && headingChoice}</Columns>
      )}

      {joinedRows.slice(0, MAX_SHOWN).map((row) => (
        <RowButton key={row.start} text={text} row={row} listRef={listRef} isAlone>
          {t.joinedRows(row.lineCount)}
        </RowButton>
      ))}

      {wrongRows.length > 0 && !isAsking && (
        <div>
          <p className="text-sm leading-6 text-gray-300">{t.wrongRowsHelp(wrongRows.length)}</p>
          <ul className="mt-2 divide-y divide-gray-800 rounded-xl border border-gray-800">
            {wrongRows.slice(0, MAX_SHOWN).map((row) => (
              <li key={row.start}>
                <RowButton text={text} row={row} listRef={listRef} cells={row.cells}>
                  {getProblemText(text, row)}
                </RowButton>
              </li>
            ))}
          </ul>
          {wrongRows.length > MAX_SHOWN && (
            <p className="mt-2 text-sm text-gray-400">{t.more(wrongRows.length - MAX_SHOWN)}</p>
          )}
          {texts.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
              <button
                type="button"
                onClick={() => {
                  // This button goes away.
                  resultRef.current?.focus();
                  choose({ texts: [...(choices.texts ?? []), ...texts] });
                }}
                className={secondaryButtonClass}
              >
                {t.acceptTexts(texts.length)}
              </button>
              <p className="text-sm leading-6 text-gray-400">{t.acceptHelp}</p>
            </div>
          )}
        </div>
      )}

      {isHeadingShown && headingChoice}
      {list.bareLinkCount > 0 && (
        <label className="flex cursor-pointer items-start gap-3 py-1 text-sm leading-6 text-gray-200">
          <input
            type="checkbox"
            checked={choices.addHttps ?? true}
            onChange={(event) => choose({ addHttps: event.target.checked })}
            className={checkboxClass}
          />
          {t.addHttps(list.bareLinkCount)}
        </label>
      )}

      {rows.length + wrongRows.length > 0 && (
        <details className="group rounded-xl border border-gray-800">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2 text-sm font-medium text-gray-200 focus-visible:outline-2 focus-visible:outline-primary-light [&::-webkit-details-marker]:hidden">
            {t.reading}
            <span
              aria-hidden="true"
              className="text-xl leading-none text-primary transition-transform group-open:rotate-45"
            >
              +
            </span>
          </summary>
          <div className="space-y-4 border-t border-gray-800 p-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="bulk-separator" className={labelClass}>
                  {t.separator}
                </label>
                <select
                  id="bulk-separator"
                  value={list.separator}
                  // Another separator gives other columns.
                  onChange={(event) =>
                    onChoose({
                      addHttps: choices.addHttps,
                      separator: event.target.value as Separator,
                    })
                  }
                  className={inputClass}
                >
                  {(Object.keys(t.separators) as Separator[]).map((separator) => (
                    <option key={separator} value={separator}>
                      {t.separators[separator]}
                    </option>
                  ))}
                </select>
              </div>
              {!areColumnsShown && list.columns.length > 1 && <ColumnFields {...fieldProps} />}
            </div>
            {!areColumnsShown && !isHeadingShown && headingChoice}
          </div>
        </details>
      )}
    </div>
  );
}

interface RowButtonProps {
  text: BulkText;
  row: RowPlace;
  listRef: RefObject<HTMLTextAreaElement | null>;
  /** What the user wrote. */
  cells?: string[];
  /** False in a list with a border. */
  isAlone?: boolean;
  children: string;
}

/** A message about one row. A tap shows the row in the text field. */
function RowButton({ text, row, listRef, cells, isAlone, children }: RowButtonProps) {
  const t = text.report;
  return (
    <button
      type="button"
      aria-label={`${t.row(row.number)}. ${children} ${t.goToRow(row.number)}`}
      onClick={() => listRef.current && showRow(listRef.current, row)}
      className={cn(
        "block min-h-11 w-full px-4 py-2.5 text-start text-sm leading-6 hover:bg-gray-800 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-light",
        isAlone && "rounded-xl border border-amber-400/60",
      )}
    >
      <span className="font-semibold text-white">{t.row(row.number)}</span>{" "}
      <span className="text-amber-300">{children}</span>
      {cells && <RowCells cells={cells} />}
    </button>
  );
}

/** Each cell has its own direction, so an Arabic page shows the start of a link. */
function RowCells({ cells }: { cells: string[] }) {
  return (
    <span className="block text-gray-400 wrap-anywhere">
      {cells.map((cell, index) => (
        <span key={index}>
          {index > 0 && " · "}
          <bdi>{cell}</bdi>
        </span>
      ))}
    </span>
  );
}

interface ColumnFieldsProps {
  text: BulkText;
  list: ReadList;
  choices: ListChoices;
  choose: (changes: ListChoices) => void;
}

/** Tells which column is the name and which one is in the code, with the first
 * code as an example. With two columns, the fields are behind one tap. */
function Columns({ children, ...props }: ColumnFieldsProps & { children: ReactNode }) {
  const { text, list } = props;
  const t = text.report;
  const [example] = list.rows;
  const examples = example && [
    <bdi key="name" className={example.name && "text-white"}>
      {keepNumberOrder(cutMiddle(example.name)) || t.noColumn}
    </bdi>,
    <bdi key="content" dir={example.isLink ? "ltr" : "auto"} className="text-white">
      {cutMiddle(getReadableContent(example))}
    </bdi>,
  ];
  const boxClass = "space-y-4 rounded-xl border border-gray-700 p-4";
  const gridClass = "grid gap-4 sm:grid-cols-2";
  if (list.columns.length > 2) {
    return (
      <div className={boxClass}>
        <div className={gridClass}>
          <ColumnFields {...props} examples={examples} />
        </div>
        {children}
      </div>
    );
  }
  return (
    <details className="text-sm leading-6 text-gray-400">
      <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-x-4 rounded-sm focus-visible:outline-2 focus-visible:outline-primary-light [&::-webkit-details-marker]:hidden">
        {examples?.map((node, index) => (
          <span key={index} className="min-w-0 wrap-anywhere">
            {getColumnLabels(props)[index]}: {node}
          </span>
        ))}
        <span className="font-medium text-primary-light underline underline-offset-4">{t.change}</span>
      </summary>
      <div className={cn(boxClass, "mt-2")}>
        <div className={gridClass}>
          <ColumnFields {...props} />
        </div>
        {children}
      </div>
    </details>
  );
}

function getColumnLabels({ text, list }: Pick<ColumnFieldsProps, "text" | "list">) {
  const { nameOnLabel, codeOpens, codeShows } = text.report;
  return [nameOnLabel, list.rows[0]?.isLink === false ? codeShows : codeOpens];
}

function ColumnFields(props: ColumnFieldsProps & { examples?: ReactNode[] }) {
  const { text, list, choices, choose, examples } = props;
  const labels = getColumnLabels(props);
  const getExample = (index: number) =>
    examples && (
      <>
        {text.report.row(list.rows[0].number)}: {examples[index]}
      </>
    );
  return (
    <>
      <ColumnSelect
        id="bulk-name-column"
        label={labels[0]}
        text={text}
        columns={list.columns}
        value={list.nameColumn}
        canBeEmpty
        onChange={(nameColumn) => choose({ nameColumn })}
      >
        {getExample(0)}
      </ColumnSelect>
      <ColumnSelect
        id="bulk-content-column"
        label={labels[1]}
        text={text}
        columns={list.columns}
        value={list.contentColumn}
        onChange={(contentColumn) =>
          choose({
            contentColumn,
            // The two columns change places.
            nameColumn:
              contentColumn === list.nameColumn ? list.contentColumn : choices.nameColumn,
          })
        }
      >
        {getExample(1)}
      </ColumnSelect>
    </>
  );
}

interface ColumnSelectProps {
  id: string;
  label: string;
  text: BulkText;
  columns: string[];
  value: number;
  canBeEmpty?: boolean;
  onChange: (column: number) => void;
  /** What one row has in the column. */
  children?: ReactNode;
}

function ColumnSelect({
  id,
  label,
  text,
  columns,
  value,
  canBeEmpty,
  onChange,
  children,
}: ColumnSelectProps) {
  const t = text.report;
  return (
    <div className="min-w-0">
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className={inputClass}
      >
        {canBeEmpty && <option value={-1}>{t.noColumn}</option>}
        {columns.map((example, index) => (
          <option key={index} value={index}>
            {t.column(index + 1, shorten(example))}
          </option>
        ))}
      </select>
      {children && (
        <p className="mt-1.5 text-sm leading-6 text-gray-400 wrap-anywhere">{children}</p>
      )}
    </div>
  );
}

/** The start and the end of a long text: both can show a wrong column. */
function cutMiddle(text: string): string {
  const letters = Array.from(text.replace(/\s+/g, " "));
  return letters.length > 60
    ? `${letters.slice(0, 35).join("")}…${letters.slice(-24).join("")}`
    : letters.join("");
}

function shorten(text: string): string {
  const letters = Array.from(text.replace(/\s+/g, " "));
  return letters.length > 24 ? `${letters.slice(0, 24).join("")}…` : letters.join("");
}

function getProblemText({ report }: BulkText, { problem, sameAs }: WrongRow): string {
  return problem === "repeated" ? report.repeated(sameAs ?? 0) : report.problem[problem];
}

/** Selects the row in the text field, and scrolls to it. */
function showRow(field: HTMLTextAreaElement, { start, end }: RowPlace) {
  field.focus({ preventScroll: true });
  field.setSelectionRange(start, end);
  // A text field cannot tell the place of a letter, and a long row has more
  // than one line. A copy with only the text before the row has that height.
  const copy = field.cloneNode() as HTMLTextAreaElement;
  copy.removeAttribute("id");
  copy.setAttribute("aria-hidden", "true");
  copy.style.cssText = `position:absolute;visibility:hidden;min-height:0;height:0;width:${field.offsetWidth}px`;
  copy.value = field.value.slice(0, start);
  field.after(copy);
  field.scrollTop = Math.max(0, copy.scrollHeight - field.clientHeight / 2);
  copy.remove();
  field.scrollIntoView({ block: "center" });
}
