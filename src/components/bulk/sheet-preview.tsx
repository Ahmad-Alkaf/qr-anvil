import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { loadPicture } from "@/lib/bulk/code-files";
import { loadMatrixMaker, type CodeMatrix } from "@/lib/bulk/code-matrix";
import type { CodeLevel } from "@/lib/bulk/code-size";
import { drawCode, getCodeDrawing, type CodeDesign } from "@/lib/bulk/draw-code";
import { drawName, loadNameFont } from "@/lib/bulk/draw-name";
import { getLabelText, type CodeEntry } from "@/lib/bulk/labels";
import { createPacer } from "@/lib/bulk/pace";
import {
  getCutLines,
  getLabelParts,
  getLabelPlace,
  getPageCount,
  PAPER_SIZES,
  type Sheet,
} from "@/lib/bulk/sheet";
import type { BulkText } from "@/lib/bulk/text";
import { cn } from "@/lib/utils";

interface SheetPreviewProps {
  text: BulkText;
  /** The codes of the user, or an example. */
  entries: readonly CodeEntry[];
  isExample: boolean;
  design: CodeDesign;
  level: CodeLevel;
  sheet: Sheet;
  hasNames: boolean;
  copies: number;
}

/** A sharp picture on each screen, and small enough for a phone. */
const PIXELS_PER_MM = 5;
/** The squares of the codes that the page showed. */
const MAX_KEPT_CODES = 500;

/** One page of the label sheet, drawn with the same places and the same code
 * as the PDF file. */
export function SheetPreview(props: SheetPreviewProps) {
  const { text, entries, isExample, design, level, sheet, hasNames, copies } = props;
  const t = text.sheet;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const kept = useRef(new Map<string, CodeMatrix>());
  const [chosenPage, setPage] = useState(0);

  const perPage = sheet.columns * sheet.rows;
  const pageCount = getPageCount(sheet, entries.length * copies);
  const page = Math.min(chosenPage, Math.max(0, pageCount - 1));
  const paper = PAPER_SIZES[sheet.paper];

  useEffect(() => {
    let isOld = false;
    const draw = async () => {
      const labels = Array.from({ length: perPage }, (_, index) =>
        entries.at(Math.floor((page * perPage + index) / copies)),
      ).slice(0, Math.max(0, entries.length * copies - page * perPage));
      const [makeMatrix, font, logo] = await Promise.all([
        loadMatrixMaker(),
        loadNameFont(labels.map((entry) => (entry ? getLabelText(entry.row) : ""))),
        design.logo && loadPicture(design.logo.image),
      ]);
      const canvas = canvasRef.current;
      if (isOld || !canvas) return;
      // The next picture is drawn apart, so the present one does not go away.
      const next = document.createElement("canvas");
      next.width = Math.round(paper.width * PIXELS_PER_MM);
      next.height = Math.round(paper.height * PIXELS_PER_MM);
      const context = next.getContext("2d");
      if (!context) return;
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, next.width, next.height);
      drawCutLines(context, sheet);

      const parts = getLabelParts(sheet, hasNames, text.isRtl);
      const pace = createPacer();
      for (const [index, entry] of labels.entries()) {
        if (!entry) continue;
        const key = `${level} ${entry.data}`;
        const matrix = kept.current.get(key) ?? makeMatrix(entry.data, level);
        if (kept.current.size >= MAX_KEPT_CODES) kept.current.clear();
        kept.current.set(key, matrix);
        const place = getLabelPlace(sheet, index, text.isRtl);
        drawCode(context, getCodeDrawing(matrix, design.logo), design.color, logo, {
          x: (place.x + parts.code.x) * PIXELS_PER_MM,
          y: (place.y + parts.code.y) * PIXELS_PER_MM,
          width: parts.code.width * PIXELS_PER_MM,
        });
        if (parts.name) {
          drawName(
            context,
            getLabelText(entry.row),
            font,
            { ...parts.name, x: place.x + parts.name.x, y: place.y + parts.name.y },
            PIXELS_PER_MM,
          );
        }
        await pace();
        if (isOld) return;
      }
      canvas.width = next.width;
      canvas.height = next.height;
      canvas.getContext("2d")?.drawImage(next, 0, 0);
    };
    // The downloads tell the user about a problem. The preview only stays.
    draw().catch(() => {});
    return () => {
      isOld = true;
    };
  }, [copies, design, entries, hasNames, level, page, paper, perPage, sheet, text.isRtl]);

  const Previous = text.isRtl ? ChevronRight : ChevronLeft;
  const Next = text.isRtl ? ChevronLeft : ChevronRight;
  return (
    <figure>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={isExample ? t.previewExample : t.preview}
        style={{ aspectRatio: `${paper.width} / ${paper.height}` }}
        className={cn("block w-full rounded-lg bg-white", isExample && "opacity-70")}
      />
      <figcaption className="my-2 flex min-h-11 items-center justify-center gap-2 text-sm text-gray-300">
        {isExample ? (
          t.previewExample
        ) : (
          <>
            {pageCount > 1 && (
              <PageButton label={t.previousPage} isDisabled={page === 0} onClick={() => setPage(page - 1)}>
                <Previous className="h-5 w-5" aria-hidden="true" />
              </PageButton>
            )}
            <span aria-live="polite">{t.page(page + 1, Math.max(1, pageCount))}</span>
            {pageCount > 1 && (
              <PageButton
                label={t.nextPage}
                isDisabled={page >= pageCount - 1}
                onClick={() => setPage(page + 1)}
              >
                <Next className="h-5 w-5" aria-hidden="true" />
              </PageButton>
            )}
          </>
        )}
      </figcaption>
    </figure>
  );
}

interface PageButtonProps {
  label: string;
  isDisabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
}

function PageButton({ label, isDisabled, onClick, children }: PageButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={isDisabled}
      onClick={onClick}
      className="flex h-11 w-11 items-center justify-center rounded-xl border border-gray-700 text-gray-200 hover:border-gray-500 focus-visible:outline-2 focus-visible:outline-primary-light disabled:opacity-40"
    >
      {children}
    </button>
  );
}

function drawCutLines(context: CanvasRenderingContext2D, sheet: Sheet) {
  context.strokeStyle = "#b8b8b8";
  // The page shows the picture much smaller, and a thinner line goes away.
  context.lineWidth = 0.7 * PIXELS_PER_MM;
  context.beginPath();
  for (const [x1, y1, x2, y2] of getCutLines(sheet)) {
    context.moveTo(x1 * PIXELS_PER_MM, y1 * PIXELS_PER_MM);
    context.lineTo(x2 * PIXELS_PER_MM, y2 * PIXELS_PER_MM);
  }
  context.stroke();
  if (!sheet.isSticker) return;
  // The paper of the stickers has these edges. The PDF file does not have them.
  context.strokeStyle = "#dcdcdc";
  for (let index = 0; index < sheet.columns * sheet.rows; index++) {
    const { x, y } = getLabelPlace(sheet, index, false);
    context.beginPath();
    context.roundRect(
      x * PIXELS_PER_MM,
      y * PIXELS_PER_MM,
      sheet.width * PIXELS_PER_MM,
      sheet.height * PIXELS_PER_MM,
      1.5 * PIXELS_PER_MM,
    );
    context.stroke();
  }
}
