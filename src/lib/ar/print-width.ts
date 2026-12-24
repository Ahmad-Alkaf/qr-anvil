import type { ErrorCorrection } from "@/lib/qr-export";

/**
 * The longest content, in bytes, of a code that needs a width of 2 cm, 3 cm,
 * and so on, for each error correction level. A longer content has more and
 * smaller squares. The limit is 0.396 mm for one square: GS1 permits no smaller
 * ones for the codes on products.
 */
const MAX_BYTES: Record<ErrorCorrection, readonly number[]> = {
  L: [192, 458, 929, 1465, 2068, 2809, 2953],
  M: [152, 362, 711, 1125, 1628, 2213, 2331],
  Q: [108, 258, 509, 805, 1168, 1579, 1663],
  H: [84, 194, 403, 625, 898, 1219, 1273],
};
/** Codes are often printed at this width, also without a hint. */
export const USUAL_WIDTH_CM = 2;

/**
 * The width in cm that a printed code needs, or null when the content is too
 * long for one code. Only digits or only capital letters need less space than
 * other text, so for them the answer can be 1 or 2 cm too large.
 */
export function getPrintWidth(content: string, level: ErrorCorrection): number | null {
  const length = new TextEncoder().encode(content).byteLength;
  const step = MAX_BYTES[level].findIndex((max) => length <= max);
  return step < 0 ? null : USUAL_WIDTH_CM + step;
}
