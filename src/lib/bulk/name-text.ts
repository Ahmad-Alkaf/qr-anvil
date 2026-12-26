/** Fits the name of a row in its place on the label. */

/** The width of a text in the unit of the font size. */
export type MeasureText = (text: string, fontSize: number) => number;

export interface FittedText {
  lines: string[];
  fontSize: number;
}

const LINE_HEIGHT = 1.25;
/** About 6 points: smaller letters are difficult to read on paper. In mm. */
const MIN_FONT_SIZE = 2.1;
const MAX_LINES = 5;
const STEP = 0.92;

export function getLineHeight(fontSize: number): number {
  return fontSize * LINE_HEIGHT;
}

/**
 * The largest letters with which the text fits between its words. When the
 * smallest letters are too large, long words break and the text ends with "…".
 */
export function fitText(
  text: string,
  box: { width: number; height: number; maxFontSize: number },
  measure: MeasureText,
): FittedText {
  const getMaxLines = (fontSize: number) =>
    Math.max(1, Math.min(MAX_LINES, Math.floor(box.height / getLineHeight(fontSize) + 0.01)));
  const smallest = Math.min(MIN_FONT_SIZE, box.maxFontSize);

  for (let fontSize = box.maxFontSize; fontSize > smallest; fontSize *= STEP) {
    const lines = wrapWords(text, (line) => measure(line, fontSize) <= box.width);
    if (lines && lines.length <= getMaxLines(fontSize)) return { lines, fontSize };
  }

  const fits = (line: string) => measure(line, smallest) <= box.width;
  const lines = wrapLetters(text, fits);
  const maxLines = getMaxLines(smallest);
  if (lines.length > maxLines) {
    const rest = splitLetters(lines.slice(maxLines - 1).join(" "));
    let count = rest.length;
    while (count > 1 && !fits(`${rest.slice(0, count).join("").trimEnd()}…`)) count--;
    lines.splice(maxLines - 1, Infinity, `${rest.slice(0, count).join("").trimEnd()}…`);
  }
  return { lines, fontSize: smallest };
}

/** Lines with whole words, or null when one word is too wide. */
function wrapWords(text: string, fits: (line: string) => boolean): string[] | null {
  const lines: string[] = [];
  for (const word of text.split(" ")) {
    if (!fits(word)) return null;
    const last = lines.at(-1);
    if (last !== undefined && fits(`${last} ${word}`)) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

/** Lines that also break inside a word that is too wide. */
function wrapLetters(text: string, fits: (line: string) => boolean): string[] {
  return text.split(" ").reduce<string[]>((lines, word) => {
    const last = lines.at(-1);
    if (last !== undefined && fits(`${last} ${word}`)) {
      lines[lines.length - 1] = `${last} ${word}`;
      return lines;
    }
    let line = "";
    for (const letter of splitLetters(word)) {
      if (line && !fits(line + letter)) {
        lines.push(line);
        line = "";
      }
      line += letter;
    }
    lines.push(line);
    return lines;
  }, []);
}

/** Letters as a person sees them: a letter with its marks, or one emoji. */
function splitLetters(text: string): string[] {
  if (typeof Intl.Segmenter === "undefined") return Array.from(text);
  return Array.from(new Intl.Segmenter().segment(text), ({ segment }) => segment);
}

const NUMBER_PARTS = /\+?\p{Nd}+(?:[ -]\p{Nd}+)+/gu;
/** "+966 50 123 4567" and "050-123-4567". "2 101" is two numbers: a building
 * and a room. */
const PHONE_NUMBER = /^\+|(?:\p{Nd}[ -]?){7}/u;

/** In a text from right to left, the parts of a phone number would change their
 * places. These marks keep them from left to right, and nobody sees them. They
 * do not isolate the number, so it stays behind "HP LaserJet" in "HP LaserJet
 * 400 13". `line` can be a part of the name. */
export function keepNumberOrder(name: string, line = name): string {
  const phones = name.match(NUMBER_PARTS)?.filter((number) => PHONE_NUMBER.test(number)) ?? [];
  return line.replace(NUMBER_PARTS, (part) =>
    phones.some((phone) => phone.includes(part)) ? `\u202d${part}\u202c` : part,
  );
}

const RTL_LETTER = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/;
const LETTER = /\p{L}/u;

/** The direction of the first letter, as `dir="auto"` finds it. */
export function getDirection(text: string): "ltr" | "rtl" {
  const first = LETTER.exec(text)?.[0];
  return first && RTL_LETTER.test(first) ? "rtl" : "ltr";
}
