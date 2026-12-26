import { MAX_ROWS } from "./list";
import { joinCells, type Separator } from "./table";

/** The place of the number in the name or in the link. */
export const NUMBER_MARK = "{n}";

export interface NumberedList {
  name: string;
  link: string;
  from: number;
  to: number;
}

/** True when the numbers give between 1 and `MAX_ROWS` rows. */
export function isNumberRange(from: number, to: number): boolean {
  return (
    Number.isInteger(from) &&
    Number.isInteger(to) &&
    from >= 0 &&
    to >= from &&
    to - from < MAX_ROWS &&
    to <= 999_999
  );
}

/** The rows "Table 1<tab>https://example.com/menu?table=1" and so on.
 * `separator` is the one of the list that gets these rows. */
export function makeNumberedList(
  { name, link, from, to }: NumberedList,
  separator: Separator = "tab",
): string {
  const clean = (text: string) => text.replace(/\s+/g, " ").trim();
  const cleanName = clean(name);
  const pattern = cleanName.includes(NUMBER_MARK) ? cleanName : `${cleanName} ${NUMBER_MARK}`;
  return Array.from({ length: to - from + 1 }, (_, index) => {
    const cells = [pattern, clean(link)].map((text) =>
      text.replaceAll(NUMBER_MARK, String(from + index)).trim(),
    );
    return joinCells(cells, separator === "none" ? "tab" : separator);
  }).join("\n");
}
