import { shortenAddress } from "@/lib/ar/format";
import { removeDirectionMarks } from "@/lib/ar/input";
import type { ListRow } from "./list";

/** File systems permit 255 bytes, and an Arabic letter has 2, an emoji 4. */
const MAX_NAME_BYTES = 180;
/** Windows does not permit these marks, and "/" makes a folder. */
const WRONG_MARKS = /[\\/:*?"<>|\u0000-\u001f\u007f]+/g;
/** Windows does not permit these names, also with an ending. */
const RESERVED = /^(?:con|prn|aux|nul|com\d|lpt\d)(?=\.|$)/i;

/** A name that each system can save: "Table 1/2" becomes "Table 1-2". */
export function toFileName(text: string): string {
  const clean = removeDirectionMarks(text.normalize("NFC"))
    .replace(WRONG_MARKS, "-")
    .replace(/\s+/g, " ")
    .replace(/^[\s.-]+|[\s.-]+$/g, "")
    .replace(RESERVED, "$&_");
  return cutToBytes(clean, MAX_NAME_BYTES).trimEnd();
}

function cutToBytes(text: string, maxBytes: number): string {
  const encoder = new TextEncoder();
  if (encoder.encode(text).byteLength <= maxBytes) return text;
  let result = "";
  let size = 0;
  for (const letter of text) {
    size += encoder.encode(letter).byteLength;
    if (size > maxBytes) break;
    result += letter;
  }
  return result;
}

/**
 * One name for each row, without the ending. It is the name of the row. A row
 * without a name gets its number and its content: "3 example.com-menu". Two
 * equal names get a number, also when only capital letters are different:
 * Windows and macOS write such files over each other.
 */
export function getFileNames(
  rows: readonly Pick<ListRow, "number" | "name" | "content" | "isLink">[],
): string[] {
  const used = new Set<string>();
  return rows.map(({ number, name, content, isLink }) => {
    const text = isLink ? shortenAddress(content) : content.slice(0, 80);
    const base = toFileName(name) || toFileName(`${number} ${toFileName(text)}`);
    let candidate = base;
    for (let copy = 2; used.has(candidate.toLowerCase()); copy++) candidate = `${base} (${copy})`;
    used.add(candidate.toLowerCase());
    return candidate;
  });
}
