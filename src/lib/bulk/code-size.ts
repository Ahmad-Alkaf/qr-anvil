/** The level without a logo, and the highest one, which a logo needs. */
export type CodeLevel = "M" | "H";

/** The most bytes in a code of version 1 to 40 (ISO/IEC 18004, byte mode). */
const MAX_BYTES: Record<CodeLevel, readonly number[]> = {
  M: [
    14, 26, 42, 62, 84, 106, 122, 152, 180, 213, 251, 287, 331, 362, 412, 450, 504, 560, 624, 666,
    711, 779, 857, 911, 997, 1059, 1125, 1190, 1264, 1370, 1452, 1538, 1628, 1722, 1809, 1911, 1989,
    2099, 2213, 2331,
  ],
  H: [
    7, 14, 24, 34, 44, 58, 64, 84, 98, 119, 137, 155, 177, 194, 220, 250, 280, 310, 338, 382, 403,
    439, 461, 511, 535, 593, 625, 658, 698, 742, 790, 842, 898, 958, 983, 1051, 1093, 1139, 1219,
    1273,
  ],
};

/** In a code of version 1 or 2, a logo covers squares that tell a reader how to
 * read the code. No error correction exists for them. */
export const MIN_LOGO_VERSION = 3;

/** True when the code must be larger than its content needs. */
export function needsLargerCode(content: string, level: CodeLevel): boolean {
  return level === "H" && getByteLength(content) <= MAX_BYTES.H[MIN_LOGO_VERSION - 1];
}

function getByteLength(content: string): number {
  return new TextEncoder().encode(content).byteLength;
}

/** The white border that a reader needs on each side, in squares. */
export const QUIET_ZONE = 4;

export function getMaxBytes(level: CodeLevel): number {
  return MAX_BYTES[level][39];
}

/**
 * The squares on one side of the code, without the white border. Only digits
 * or only capital letters need less space, so for them the answer can be too
 * large. Null when the content does not fit in one code.
 */
export function getSquareCount(content: string, level: CodeLevel): number | null {
  const length = getByteLength(content);
  const index = MAX_BYTES[level].findIndex((max) => length <= max);
  if (index < 0) return null;
  return 17 + 4 * (needsLargerCode(content, level) ? MIN_LOGO_VERSION : index + 1);
}

/** GS1 permits no smaller squares for the codes on products, in mm. */
const MIN_SQUARE_MM = 0.396;

/** True when the squares are large enough for the camera of each phone.
 * `width` is the printed width in mm, with the white border. */
export function isWideEnough(squareCount: number, width: number): boolean {
  return width / (squareCount + 2 * QUIET_ZONE) >= MIN_SQUARE_MM;
}
