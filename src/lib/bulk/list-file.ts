/** Reads the text of a list file (CSV, TSV, or TXT) in the browser. */

const MAX_FILE_SIZE = 1024 * 1024;

export type ListFileProblem = "too-large" | "spreadsheet" | "not-text" | "unreadable" | "empty";

export class ListFileError extends Error {
  constructor(public readonly problem: ListFileProblem) {
    super(`The list file cannot be used: ${problem}`);
    this.name = "ListFileError";
  }
}

export interface ListFile {
  text: string;
  /** The file does not tell its letters, so some of them can be wrong. */
  isGuess: boolean;
}

export async function readListFile(file: File): Promise<ListFile> {
  if (file.size > MAX_FILE_SIZE) {
    // An Excel file is usually larger than the same list as text.
    const start = await readBytes(file.slice(0, 8));
    throw new ListFileError(isSpreadsheet(start) ? "spreadsheet" : "too-large");
  }
  const list = decodeListFile(await readBytes(file));
  if (!list.text.trim()) throw new ListFileError("empty");
  return list;
}

async function readBytes(blob: Blob): Promise<Uint8Array> {
  try {
    return new Uint8Array(await blob.arrayBuffer());
  } catch {
    throw new ListFileError("unreadable");
  }
}

/** The first bytes of an .xlsx, .ods, or .numbers file (ZIP), and of an .xls file. */
const SPREADSHEET_STARTS = [
  [0x50, 0x4b, 0x03, 0x04],
  [0xd0, 0xcf, 0x11, 0xe0],
];

function isSpreadsheet(bytes: Uint8Array): boolean {
  return SPREADSHEET_STARTS.some((start) => start.every((byte, index) => bytes[index] === byte));
}

export function decodeListFile(bytes: Uint8Array): ListFile {
  if (isSpreadsheet(bytes)) throw new ListFileError("spreadsheet");
  // Excel writes "Unicode text" in UTF-16.
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return { text: decode(bytes, "utf-16le"), isGuess: false };
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return { text: decode(bytes, "utf-16be"), isGuess: false };
  if (bytes.includes(0)) throw new ListFileError("not-text");
  try {
    return { text: decode(bytes, "utf-8", { fatal: true }), isGuess: false };
  } catch {
    // Excel for Windows writes "CSV" in the old letters of the computer.
    return { text: decode(bytes, isArabic(bytes) ? "windows-1256" : "windows-1252"), isGuess: true };
  }
}

/** The decoder removes the byte order mark. A text field changes the line ends
 * of Windows, so its text would not be the text that the page put there. */
function decode(bytes: Uint8Array, encoding: string, options?: TextDecoderOptions): string {
  return new TextDecoder(encoding, options).decode(bytes).replace(/\r\n?/g, "\n");
}

/** In an Arabic word, all letters are above 127 in the old Windows letters. In
 * a French or a German word, only one or two of them are. */
function isArabic(bytes: Uint8Array): boolean {
  let high = 0;
  let inWord = 0;
  bytes.forEach((byte, index) => {
    if (byte < 0x80) return;
    high++;
    if (bytes[index - 1] >= 0x80 || bytes[index + 1] >= 0x80) inWord++;
  });
  return inWord * 2 > high;
}
