import { CheckCircle2, Loader2, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRef } from "react";
import type { Account } from "@/lib/ar/account";
import { getRowRanges } from "@/lib/bulk/editable-codes";
import type { ListRow, SameNameChoice } from "@/lib/bulk/list";
import type { BulkText } from "@/lib/bulk/text";
import { getSignInHref } from "@/lib/sign-in";
import { SameNames } from "./same-names";
import { linkClass, primaryButtonClass, secondaryButtonClass } from "./styles";
import { MODE_ID } from "./use-bulk-work";
import type { EditableCodes } from "./use-editable-codes";

interface EditablePanelProps {
  text: BulkText;
  account: Account;
  rows: readonly ListRow[];
  /** The text when the list has no codes. */
  noRows: string;
  codes: EditableCodes;
  /** False while a logo is not ready: the codes would not have it. */
  canCreate: boolean;
  onCreate: () => void;
  onChooseSameNames: (choice: SameNameChoice) => void;
}

/** The step between the list and the files of Tracked codes: the sign-in, the
 * number of codes that are possible now, and what is done. */
export function EditablePanel(props: EditablePanelProps) {
  return (
    <div className="mt-4 space-y-3 rounded-xl border border-gray-700 p-4 text-sm leading-6 text-gray-300">
      <PanelContent {...props} />
    </div>
  );
}

function PanelContent({
  text,
  account,
  rows,
  noRows,
  codes,
  canCreate,
  onCreate,
  onChooseSameNames,
}: EditablePanelProps) {
  const t = text.editable;
  const statusRef = useRef<HTMLDivElement>(null);
  if (account.state === "unknown") return <Working>{t.checking}</Working>;

  if (account.state === "signed-out") {
    return (
      <>
        <p>{t.signInHelp}</p>
        <Link
          href={getSignInHref(`${text.path}#${MODE_ID}`, text.signInPath)}
          className={primaryButtonClass}
        >
          {t.signIn}
        </Link>
      </>
    );
  }

  if (!codes.isLoaded) {
    return codes.isFailed ? (
      <Failed text={text} onRetry={codes.load} />
    ) : (
      <Working>{t.checking}</Working>
    );
  }

  if (rows.length === 0) return <p>{noRows}</p>;

  const { ready, open, undecided, refused, normal, sameNames, possible, run, stop } = codes;
  const missing = open.length + undecided.length + refused.length;
  if (ready.length + missing === 0) return <p>{t.noLinks}</p>;

  const isAllReady = missing === 0;
  const isLimited = possible < open.length;
  return (
    <>
      {!run && sameNames.length > 0 && (
        <SameNames text={text} rows={sameNames} onChoose={onChooseSameNames} />
      )}
      {!run && open.length > 0 && possible > 0 && (
        <p className="text-base font-medium text-white">{t.possible(possible, open.length)}</p>
      )}
      {!run && isLimited && (
        <p className={possible === 0 ? "text-amber-300" : undefined}>
          {possible === 0 ? t.limitReached : t.limit}
        </p>
      )}
      {normal.length > 0 && <p>{t.normalRows(normal.length)}</p>}
      {ready.length > 0 && possible > 0 && !run && !stop && <p>{t.alreadyReady(ready.length)}</p>}

      <div ref={statusRef} tabIndex={-1} aria-live="polite" className="space-y-2 outline-none">
        {run && (
          <>
            <Working>{t.creating(run.done, run.total)}</Working>
            <div className="h-2 overflow-hidden rounded-full bg-gray-700" aria-hidden="true">
              <div
                className="h-full rounded-full bg-primary transition-[width]"
                style={{ width: `${(run.done / (run.total || 1)) * 100}%` }}
              />
            </div>
          </>
        )}
        {/* The text for the limit of the account tells more than "busy". */}
        {!run && stop && (stop !== "busy" || possible > 0) && (
          <p className="flex items-start gap-2 text-amber-300">
            <TriangleAlert className="mt-1 h-4 w-4 shrink-0" aria-hidden="true" />
            {t.stop[stop]}
          </p>
        )}
        {!run && isAllReady && (
          <p className="flex items-start gap-2 font-medium text-white">
            <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
            {t.allReady}
          </p>
        )}
        {!run && !isAllReady && ready.length > 0 && (
          <Ranges label={t.doneRows} ranges={getRowRanges(rows, ready)} />
        )}
        {!run && ready.length > 0 && open.length > 0 && (
          <Ranges label={t.waitingRows} ranges={getRowRanges(rows, open)} />
        )}
        {!run && refused.length > 0 && (
          <div className="text-amber-300">
            <Ranges label={t.refusedRows} ranges={getRowRanges(rows, refused)} />
            <p>{t.refusedHelp}</p>
          </div>
        )}
      </div>

      {codes.isFailed && !run && <Failed text={text} onRetry={codes.load} />}
      {!run && possible > 0 && (
        <button
          type="button"
          onClick={() => {
            // This button goes away while the page makes the codes.
            statusRef.current?.focus();
            onCreate();
          }}
          disabled={!canCreate}
          className={primaryButtonClass}
        >
          {t.create(possible)}
        </button>
      )}
      {/* The question for the names has this link too. */}
      {ready.length > 0 && !run && sameNames.length === 0 && (
        <p>
          <Link href={text.codesPath} className={linkClass}>
            {t.openCodes}
          </Link>
          {". "}
          {t.changeLater}
        </p>
      )}
    </>
  );
}

function Working({ children }: { children: string }) {
  return (
    <p className="flex items-center gap-2">
      <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
      {children}
    </p>
  );
}

function Failed({ text, onRetry }: { text: BulkText; onRetry: () => void }) {
  return (
    <div role="alert" className="space-y-3">
      <p className="text-amber-300">{text.editable.loadFailed}</p>
      <button type="button" onClick={onRetry} className={secondaryButtonClass}>
        {text.editable.tryAgain}
      </button>
    </div>
  );
}

export function Ranges({ label, ranges }: { label: string; ranges: string[] }) {
  return (
    <p>
      {label}{" "}
      {ranges.map((range, index) => (
        <span key={range}>
          {index > 0 && ", "}
          <bdi dir="ltr" className="font-medium text-white">
            {range}
          </bdi>
        </span>
      ))}
      .
    </p>
  );
}
