import { FileSpreadsheet, ListOrdered, Sparkles, Trash2 } from "lucide-react";
import { useRef, useState, type DragEvent, type RefObject } from "react";
import { findHiddenLinks } from "@/lib/bulk/html-links";
import { isNewList } from "@/lib/bulk/list-change";
import { ListFileError, readListFile, type ListFileProblem } from "@/lib/bulk/list-file";
import { isNumberRange, makeNumberedList } from "@/lib/bulk/numbered-list";
import type { Separator } from "@/lib/bulk/table";
import type { BulkText } from "@/lib/bulk/text";
import { cn } from "@/lib/utils";
import { inputClass, labelClass, primaryButtonClass, secondaryButtonClass, textButtonClass } from "./styles";

interface ListInputProps {
  text: BulkText;
  listRef: RefObject<HTMLTextAreaElement | null>;
  value: string;
  /** The separator that the page uses for the list now. */
  separator: Separator;
  /** `isNew` is true when the text is another list, so the choices for the
   * columns of the earlier list have no meaning. */
  onChange: (value: string, isNew: boolean) => void;
}

/** The files that a user can choose. A spreadsheet file gives a message that
 * tells how to go on. In a list without it, the user sees only a gray file. */
const FILE_TYPES =
  ".csv,.tsv,.tab,.txt,.xlsx,.xls,.ods,.numbers,text/csv,text/plain,text/tab-separated-values,text/comma-separated-values,application/csv,application/vnd.ms-excel";

/** A phone needs some seconds to insert so many letters as typed text. */
const LONG_PASTE = 3000;

type Notice =
  | { kind: "file"; name: string; isGuess: boolean }
  | { kind: "problem"; problem: ListFileProblem }
  | { kind: "restored" }
  | { kind: "linksLost" };

/** The text for the "Undo" button, and why the page changed it. */
interface LastText {
  value: string;
  reason: "replaced" | "cleared" | "linksShown";
}

export function ListInput({ text, listRef, value, separator, onChange }: ListInputProps) {
  const t = text.list;
  const fileRef = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  const [last, setLast] = useState<LastText | null>(null);
  const [isNumbered, setIsNumbered] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  /** The paste that comes now: over the full list, or with links behind the
   * words that the page cannot show. */
  const paste = useRef({ isAll: false, isLinkLost: false });
  const isPastedList = (next: string) => paste.current.isAll || isNewList(value, next);

  const replace = (next: string, reason: LastText["reason"] = "replaced") => {
    setLast(value.trim() && value !== next ? { value, reason } : null);
    setNotice(null);
    onChange(next, true);
  };

  const openFile = async (file: File) => {
    try {
      const { text: content, isGuess } = await readListFile(file);
      replace(content);
      setNotice({ kind: "file", name: file.name, isGuess });
    } catch (error) {
      const problem = error instanceof ListFileError ? error.problem : "unreadable";
      setNotice({ kind: "problem", problem });
    }
  };

  const hasFile = (event: DragEvent) => event.dataTransfer.types.includes("Files");

  return (
    <div>
      <label htmlFor="bulk-list" className="sr-only">
        {t.label}
      </label>
      <p id="bulk-list-help" className="mb-3 text-sm leading-6 text-gray-300">
        {t.help}
      </p>
      <div
        className="relative"
        onDragOver={(event) => {
          if (!hasFile(event)) return;
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(event) => {
          setIsDragging(false);
          const file = event.dataTransfer.files[0];
          if (!file) return;
          event.preventDefault();
          void openFile(file);
        }}
      >
        <textarea
          ref={listRef}
          id="bulk-list"
          // Without a text, "auto" shows the placeholder from left to right.
          dir={value ? "auto" : text.isRtl ? "rtl" : "ltr"}
          rows={7}
          value={value}
          placeholder={t.placeholder}
          aria-describedby="bulk-list-help"
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          onPaste={(event) => {
            const { selectionStart, selectionEnd } = event.currentTarget;
            const rest = value.slice(0, selectionStart) + value.slice(selectionEnd);
            const isAll = rest.trim() === "";
            // The text field changes the line ends of Windows in the same way.
            const pasted = event.clipboardData.getData("text/plain").replace(/\r\n?/g, "\n");
            const hidden = findHiddenLinks(pasted, event.clipboardData.getData("text/html"));
            const isLinkLost = hidden?.list === null;
            paste.current = { isAll, isLinkLost };
            if (hidden && hidden.list !== null) {
              event.preventDefault();
              const insert = (part: string) =>
                value.slice(0, selectionStart) + part + value.slice(selectionEnd);
              const next = insert(hidden.list);
              setNotice(null);
              setLast({ value: insert(pasted), reason: "linksShown" });
              onChange(next, isPastedList(next));
            } else if (isAll && pasted.length > LONG_PASTE) {
              event.preventDefault();
              replace(pasted);
              if (isLinkLost) setNotice({ kind: "linksLost" });
            }
            // The change comes before the timer.
            window.setTimeout(() => {
              paste.current = { isAll: false, isLinkLost: false };
            });
          }}
          onChange={(event) => {
            const next = event.target.value;
            setLast(null);
            setNotice(paste.current.isLinkLost ? { kind: "linksLost" } : null);
            onChange(next, isPastedList(next));
          }}
          className={cn(
            inputClass,
            "block max-h-96 min-h-44 resize-y leading-7 tab-size-4 wrap-anywhere",
          )}
        />
        {isDragging && (
          <p className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-xl border-2 border-dashed border-primary bg-gray-900/90 text-base font-semibold text-white">
            {t.dropHere}
          </p>
        )}
      </div>

      <input
        ref={fileRef}
        type="file"
        accept={FILE_TYPES}
        aria-label={t.openFile}
        onChange={(event) => {
          const input = event.currentTarget;
          const file = input.files?.[0];
          if (file) void openFile(file);
          // The same file can be opened again after a correction.
          input.value = "";
        }}
        className="hidden"
      />
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className={secondaryButtonClass}
        >
          <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
          {t.openFile}
        </button>
        <button
          type="button"
          aria-expanded={isNumbered}
          aria-controls="bulk-numbered"
          onClick={() => setIsNumbered(!isNumbered)}
          className={secondaryButtonClass}
        >
          <ListOrdered className="h-4 w-4" aria-hidden="true" />
          {t.numbered}
        </button>
        {value.trim() ? (
          <button type="button" onClick={() => replace("", "cleared")} className={secondaryButtonClass}>
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            {t.clear}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => replace(t.exampleRows)}
            className={secondaryButtonClass}
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            {t.example}
          </button>
        )}
      </div>

      <div
        ref={noticeRef}
        tabIndex={-1}
        aria-live="polite"
        className="text-sm leading-6 text-gray-300 outline-none"
      >
        {notice?.kind === "file" && (
          <p className="mt-3 wrap-anywhere">
            {t.fileOpened(notice.name)}
            {notice.isGuess && <span className="block text-amber-300">{t.fileGuess}</span>}
          </p>
        )}
        {notice?.kind === "problem" && (
          <p className="mt-3 text-red-400">{t.fileProblem[notice.problem]}</p>
        )}
        {notice?.kind === "restored" && <p className="mt-3">{t.restored}</p>}
        {notice?.kind === "linksLost" && <p className="mt-3 text-amber-300">{t.linksLost}</p>}
        {last && (
          <p className="flex flex-wrap items-center gap-x-2">
            {t[last.reason]}
            <button
              type="button"
              className={textButtonClass}
              onClick={() => {
                // This button goes away.
                noticeRef.current?.focus();
                setLast(null);
                setNotice({ kind: "restored" });
                onChange(last.value, true);
              }}
            >
              {t.undo}
            </button>
          </p>
        )}
      </div>

      <div id="bulk-numbered" hidden={!isNumbered}>
        <NumberedListForm
          text={text}
          onAdd={(list) => {
            const rows = makeNumberedList(list, separator);
            setIsNumbered(false);
            setNotice(null);
            setLast(null);
            onChange(value.trim() ? `${value.trimEnd()}\n${rows}` : rows, !value.trim());
            listRef.current?.focus({ preventScroll: true });
          }}
        />
      </div>
    </div>
  );
}

interface NumberedListFormProps {
  text: BulkText;
  onAdd: (list: { name: string; link: string; from: number; to: number }) => void;
}

function NumberedListForm({ text, onAdd }: NumberedListFormProps) {
  const t = text.numbered;
  const [name, setName] = useState(t.nameDefault);
  const [link, setLink] = useState("");
  const [from, setFrom] = useState(String(t.defaults.from));
  const [to, setTo] = useState(String(t.defaults.to));
  const list = { name, link, from: Number.parseInt(from, 10), to: Number.parseInt(to, 10) };
  const isRange = isNumberRange(list.from, list.to);
  const canAdd = isRange && name.trim() !== "" && link.trim() !== "";
  const [firstName, firstLink] = makeNumberedList({
    ...list,
    from: isRange ? list.from : 1,
    to: isRange ? list.from : 1,
  }).split("\t");

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (canAdd) onAdd(list);
      }}
      className="mt-3 space-y-4 rounded-xl border border-gray-700 p-4"
    >
      <p className="font-medium text-white">{t.title}</p>
      <div className="grid gap-4 sm:grid-cols-[1fr_7rem_7rem]">
        <div>
          <label htmlFor="bulk-numbered-name" className={labelClass}>
            {t.name}
          </label>
          <input
            id="bulk-numbered-name"
            dir="auto"
            value={name}
            maxLength={200}
            autoComplete="off"
            onChange={(event) => setName(event.target.value)}
            className={inputClass}
          />
        </div>
        <div className="grid grid-cols-2 gap-4 sm:contents">
          {(
            [
              ["bulk-numbered-from", t.from, from, setFrom],
              ["bulk-numbered-to", t.to, to, setTo],
            ] as const
          ).map(([id, label, number, setNumber]) => (
            <div key={id}>
              <label htmlFor={id} className={labelClass}>
                {label}
              </label>
              <input
                id={id}
                type="number"
                inputMode="numeric"
                min={0}
                max={999_999}
                value={number}
                aria-invalid={!isRange || undefined}
                aria-describedby="bulk-numbered-range"
                onChange={(event) => setNumber(event.target.value)}
                className={inputClass}
              />
            </div>
          ))}
        </div>
      </div>
      <p
        id="bulk-numbered-range"
        aria-live="polite"
        className={cn("text-sm text-red-400", isRange && "hidden")}
      >
        {!isRange && t.wrongRange}
      </p>
      <div>
        <label htmlFor="bulk-numbered-link" className={labelClass}>
          {t.link}
        </label>
        <input
          id="bulk-numbered-link"
          dir="ltr"
          type="text"
          inputMode="url"
          value={link}
          placeholder={t.linkPlaceholder}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-describedby="bulk-numbered-link-help"
          onChange={(event) => setLink(event.target.value)}
          className={inputClass}
        />
        <p id="bulk-numbered-link-help" className="mt-1.5 text-sm leading-6 text-gray-400">
          {t.linkHelp}
        </p>
      </div>
      {link.trim() && (
        <p className="text-sm leading-6 text-gray-300 wrap-anywhere">
          {t.firstRow} <bdi className="text-white">{firstName}</bdi>{" "}
          <bdi dir="ltr" className="text-gray-400">
            {firstLink}
          </bdi>
        </p>
      )}
      <button type="submit" disabled={!canAdd} className={cn(primaryButtonClass, "w-full sm:w-auto")}>
        {t.add(isRange ? list.to - list.from + 1 : 0)}
      </button>
    </form>
  );
}

