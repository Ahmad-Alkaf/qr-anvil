/** Marks that set the text direction. Phones add them to text that is copied
 * from a right-to-left app, and they break an address or a number. */
const DIRECTION_MARKS = /[\u061c\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g;

export function removeDirectionMarks(value: string): string {
  return value.replace(DIRECTION_MARKS, "");
}

/** Arabic keyboards type ٠-٩, and Persian and Urdu keyboards type ۰-۹. */
export function toLatinDigits(value: string): string {
  return value
    .replace(/[\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0));
}
