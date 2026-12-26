import { shortenAddress } from "@/lib/ar/format";
import type { ListRow } from "./list";

/** One code in the files. */
export interface CodeEntry {
  row: ListRow;
  /** The text in the code: the content of the row, or the short link. */
  data: string;
  /** The short link of an editable code. */
  shortLink: string | null;
}

/** The text on the label. A row without a name shows its content, so that the
 * person who cuts the labels knows which one is which. */
export function getLabelText({ name, content, isLink }: ListRow): string {
  return name || (isLink ? shortenAddress(content) : content.replace(/\s+/g, " "));
}

/** The labels of one sheet file: each code `copies` times, one after the other. */
export function repeatEntries(entries: readonly CodeEntry[], copies: number): CodeEntry[] {
  return entries.flatMap((entry) => Array.from({ length: copies }, () => entry));
}
