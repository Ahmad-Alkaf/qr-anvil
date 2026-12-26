import { toLatinDigits } from "./input";

/** "#1a2b3c" for each usual way to write a color code, or null. */
export function parseHexColor(input: string): string | null {
  const digits = toLatinDigits(input).trim().replace(/^#/, "").toLowerCase();
  if (/^[0-9a-f]{6}$/.test(digits)) return `#${digits}`;
  if (/^[0-9a-f]{3}$/.test(digits)) return `#${digits.replace(/./g, "$&$&")}`;
  return null;
}

/** Relative luminance (WCAG 2) of "#rrggbb". */
function getLuminance(color: string): number {
  const [red, green, blue] = [1, 3, 5].map((start) => {
    const channel = Number.parseInt(color.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

export type ColorProblem = "inverted" | "low-contrast";

/** Below this contrast, phone cameras start to miss the pattern. */
const MIN_CONTRAST = 3;

/** The contrast ratio (WCAG 2) of two colors "#rrggbb": 1 to 21. */
export function getContrast(first: string, second: string): number {
  const [dark, light] = [getLuminance(first), getLuminance(second)].sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
}

/** Colors that many readers cannot read, or null. A transparent code goes on
 * a light surface, so the check uses white for it. */
export function getColorProblem(foreground: string, background: string): ColorProblem | null {
  const surface = background === "transparent" ? "#ffffff" : background;
  if (getContrast(foreground, surface) < MIN_CONTRAST) return "low-contrast";
  return getLuminance(foreground) > getLuminance(surface) ? "inverted" : null;
}
