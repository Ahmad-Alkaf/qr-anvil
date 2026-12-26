/**
 * The classes of `components/ar/styles.ts`, for the tool that both languages
 * use: the English stylesheet does not read the files in `components/ar`.
 * Inputs have 16 px text: with less, iPhones zoom in at a touch.
 */
export const inputClass =
  "w-full rounded-xl border border-gray-700 bg-gray-800 px-4 py-3 text-base text-white shadow-sm transition-colors placeholder:text-gray-500 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30 aria-invalid:border-red-500";

export const labelClass = "mb-1.5 block text-sm font-medium text-gray-200";

const buttonClass =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-light disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50";

export const primaryButtonClass = `${buttonClass} bg-primary px-5 py-2.5 text-base font-semibold text-white shadow-sm hover:bg-primary-dark`;

export const secondaryButtonClass = `${buttonClass} border border-gray-700 px-4 py-2.5 text-sm font-medium text-gray-200 hover:border-gray-500 hover:bg-gray-800`;

/** A button that looks like a link, with the height for a finger. */
export const textButtonClass =
  "inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-primary-light";

export const linkClass = "font-medium text-primary underline underline-offset-4 hover:text-white";

export const checkboxClass = "mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-primary";

export const cardClass = "rounded-2xl border border-gray-800 bg-gray-900 p-4 sm:p-6";
