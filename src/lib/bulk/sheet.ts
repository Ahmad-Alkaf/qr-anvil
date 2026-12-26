/** The label sheets, and the place of each part of a label. All sizes are in mm. */

export type Paper = "a4" | "letter";

export const PAPER_SIZES: Record<Paper, { width: number; height: number }> = {
  a4: { width: 210, height: 297 },
  letter: { width: 215.9, height: 279.4 },
};

export interface Sheet {
  id: string;
  paper: Paper;
  columns: number;
  rows: number;
  /** The size of one label. */
  width: number;
  height: number;
  /** The left and the top edge of the first label. */
  left: number;
  top: number;
  /** The space between two columns. There is no space between two rows. */
  gap: number;
  /** The usual product number of a sticker sheet, or null for normal paper. */
  stickers: string | null;
}

/** Printers do not print on the edge of the paper. */
const PAPER_MARGIN = 10;

function plainSheet(paper: Paper, columns: number, rows: number): Sheet {
  const { width, height } = PAPER_SIZES[paper];
  return {
    id: `${paper}-${columns * rows}`,
    paper,
    columns,
    rows,
    width: (width - 2 * PAPER_MARGIN) / columns,
    height: (height - 2 * PAPER_MARGIN) / rows,
    left: PAPER_MARGIN,
    top: PAPER_MARGIN,
    gap: 0,
    stickers: null,
  };
}

/** The labels are in the center of the paper. */
function stickerSheet(
  paper: Paper,
  stickers: string,
  [columns, rows]: [number, number],
  [width, height]: [number, number],
  gap: number,
): Sheet {
  const page = PAPER_SIZES[paper];
  return {
    id: `${paper}-stickers-${columns * rows}`,
    paper,
    columns,
    rows,
    width,
    height,
    left: (page.width - columns * width - (columns - 1) * gap) / 2,
    top: (page.height - rows * height) / 2,
    gap,
    stickers,
  };
}

const INCH = 25.4;

/** The number of columns and rows on normal paper. */
const PLAIN_GRIDS = [
  [1, 1],
  [2, 2],
  [3, 4],
  [4, 6],
  [5, 8],
] as const;

export const SHEETS: readonly Sheet[] = [
  ...PLAIN_GRIDS.map(([columns, rows]) => plainSheet("a4", columns, rows)),
  stickerSheet("a4", "Avery L7163", [2, 7], [99.1, 38.1], 2.5),
  stickerSheet("a4", "Avery L7160", [3, 7], [63.5, 38.1], 2.5),
  stickerSheet("a4", "Avery L7651", [5, 13], [38.1, 21.2], 2.5),
  ...PLAIN_GRIDS.map(([columns, rows]) => plainSheet("letter", columns, rows)),
  stickerSheet("letter", "Avery 5163", [2, 5], [4 * INCH, 2 * INCH], 0.1875 * INCH),
  stickerSheet("letter", "Avery 5160", [3, 10], [2.625 * INCH, INCH], 0.125 * INCH),
];

export const DEFAULT_SHEET_ID = "a4-12";

export function getSheet(id: string): Sheet {
  return SHEETS.find((sheet) => sheet.id === id) ?? getSheet(DEFAULT_SHEET_ID);
}

/** The sheet of the other paper that is most similar. */
export function getSheetForPaper(sheet: Sheet, paper: Paper): Sheet {
  if (sheet.paper === paper) return sheet;
  const count = sheet.columns * sheet.rows;
  const difference = (other: Sheet) => Math.abs(other.columns * other.rows - count);
  const isSticker = sheet.stickers !== null;
  return SHEETS.filter(
    (other) => other.paper === paper && (other.stickers !== null) === isSticker,
  ).reduce((best, other) => (difference(other) < difference(best) ? other : best));
}

export function getPageCount(sheet: Sheet, labelCount: number): number {
  return Math.ceil(labelCount / (sheet.columns * sheet.rows));
}

/** The left and the top edge of the label with this index on its page. In a
 * right-to-left language the first label is at the right. */
export function getLabelPlace(sheet: Sheet, index: number, isRtl: boolean) {
  const column = index % sheet.columns;
  const row = Math.floor(index / sheet.columns);
  return {
    x: sheet.left + (isRtl ? sheet.columns - 1 - column : column) * (sheet.width + sheet.gap),
    y: sheet.top + row * sheet.height,
  };
}

/** The lines where a person cuts normal paper: [x1, y1, x2, y2]. */
export function getCutLines(sheet: Sheet): [number, number, number, number][] {
  const count = sheet.columns * sheet.rows;
  if (sheet.stickers || count === 1) return [];
  const right = sheet.left + sheet.columns * sheet.width;
  const bottom = sheet.top + sheet.rows * sheet.height;
  const columns = Array.from({ length: sheet.columns + 1 }, (_, index) => {
    const x = sheet.left + index * sheet.width;
    return [x, sheet.top, x, bottom] as [number, number, number, number];
  });
  const rows = Array.from({ length: sheet.rows + 1 }, (_, index) => {
    const y = sheet.top + index * sheet.height;
    return [sheet.left, y, right, y] as [number, number, number, number];
  });
  return [...columns, ...rows];
}

/** The places in one label, from its left and top edge. */
export interface LabelParts {
  /** The square of the code, with its white border. */
  code: { x: number; y: number; width: number };
  /** The place of the name, or null when the label has only the code. */
  name: {
    x: number;
    y: number;
    width: number;
    height: number;
    /** Beside the code, the name starts at the side of the code. */
    align: "center" | "left" | "right";
    maxFontSize: number;
  } | null;
}

/** A label that is much wider than high has the name beside the code. */
const WIDE = 1.35;

export function getLabelParts(sheet: Sheet, hasName: boolean, isRtl: boolean): LabelParts {
  const { width, height } = sheet;
  const padding = clamp(Math.min(width, height) * 0.05, 1.5, 8);
  const innerWidth = width - 2 * padding;
  const innerHeight = height - 2 * padding;
  if (!hasName) {
    const side = Math.min(innerWidth, innerHeight);
    return {
      code: { x: (width - side) / 2, y: (height - side) / 2, width: side },
      name: null,
    };
  }
  if (width / height >= WIDE) {
    const side = Math.min(innerHeight, innerWidth / 2);
    const nameWidth = innerWidth - side - padding;
    return {
      code: {
        x: isRtl ? width - padding - side : padding,
        y: (height - side) / 2,
        width: side,
      },
      name: {
        x: isRtl ? padding : padding + side + padding,
        y: padding,
        width: nameWidth,
        height: innerHeight,
        align: isRtl ? "right" : "left",
        maxFontSize: clamp(innerHeight * 0.2, 3, 9),
      },
    };
  }
  const nameHeight = clamp(height * 0.19, 6, 45);
  const side = Math.min(innerWidth, innerHeight - nameHeight);
  const top = (height - side - nameHeight) / 2;
  return {
    code: { x: (width - side) / 2, y: top, width: side },
    name: {
      x: padding,
      y: top + side,
      width: innerWidth,
      height: nameHeight,
      align: "center",
      maxFontSize: nameHeight * 0.55,
    },
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
