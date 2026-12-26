/** The rows of a list, without the empty ones. */
function getLines(text: string): string[] {
  return text
    .split(/\r\n|\n|\r/)
    .map((line) => line.trim())
    .filter(Boolean);
}

/**
 * True when the user put another list in the place of the earlier one. The
 * choices for the columns then have no meaning. An edit of some rows keeps
 * them. `last` is the text before the change.
 */
export function isNewList(last: string, next: string): boolean {
  const lastLines = getLines(last);
  const nextLines = new Set(getLines(next));
  if (lastLines.length === 0 || nextLines.size === 0) return true;
  if (lastLines.some((line) => nextLines.has(line))) return false;
  // No row is the same. In a list with one row, that is also true for each
  // letter that the user types.
  const length = Math.min(last.length, next.length);
  let same = 0;
  while (same < length && last[same] === next[same]) same++;
  let sameEnd = 0;
  while (sameEnd < length - same && last.at(-1 - sameEnd) === next.at(-1 - sameEnd)) sameEnd++;
  const removed = last.length - same - sameEnd;
  return lastLines.length > 1 ? removed > 1 : removed * 2 > last.trim().length;
}
