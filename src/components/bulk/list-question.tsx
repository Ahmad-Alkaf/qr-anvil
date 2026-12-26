import { CircleHelp } from "lucide-react";
import type { ListQuestion as Question } from "@/lib/bulk/list";
import type { Reading } from "@/lib/bulk/reading";
import type { BulkText } from "@/lib/bulk/text";

interface ListQuestionProps {
  text: BulkText;
  question: Question;
  onAnswer: (reading: Reading) => void;
}

/** Asks what the codes must open when the list does not prove it. The question
 * stays after the answer, so that the user can change the answer. */
export function ListQuestion({ text, question, onAnswer }: ListQuestionProps) {
  const t = text.question;
  const { isLink, options, answer, rows } = question;
  const same = rows.map((_, row) =>
    getSameStart(options.map(({ examples }) => examples[row].content).filter(Boolean)),
  );
  return (
    <fieldset className="rounded-xl border-2 border-amber-400/60 p-4">
      <legend className="sr-only">{isLink ? t.link : t.text}</legend>
      <p className="flex items-start gap-2 text-lg font-semibold text-white" aria-hidden="true">
        <CircleHelp className="mt-1 h-5 w-5 shrink-0 text-amber-300" />
        {isLink ? t.link : t.text}
      </p>
      <p className="mt-2 text-sm leading-6 text-gray-300">
        {t.example(rows.map(({ number }) => number))}
        {rows.map((row) => (
          <bdi key={row.number} className="block font-mono text-gray-400 wrap-anywhere">
            {row.text}
          </bdi>
        ))}
      </p>
      <div className="mt-3 space-y-2">
        {options.map(({ reading, heading, examples }, index) => (
          <label
            key={index}
            className="flex cursor-pointer items-start gap-3 rounded-xl border-2 border-gray-700 px-4 py-3 text-sm leading-6 text-gray-300 transition-colors hover:border-gray-500 has-[:checked]:border-primary-light has-[:checked]:bg-primary/10 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary-light"
          >
            <input
              type="radio"
              name="bulk-question"
              checked={answer === index}
              onChange={() => onAnswer(reading)}
              className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-primary outline-none"
            />
            <span className="min-w-0 space-y-2">
              {heading && (
                <bdi className="block text-base font-semibold text-white wrap-anywhere">{heading}</bdi>
              )}
              {examples.map(
                ({ name, content }, row) =>
                  content && (
                    <span key={row} className="block">
                      <bdi
                        dir={isLink ? "ltr" : "auto"}
                        className="block text-base text-white wrap-anywhere"
                      >
                        {content.slice(0, same[row])}
                        <strong className="font-bold text-amber-300">
                          {content.slice(same[row])}
                        </strong>
                      </bdi>
                      <span className="block wrap-anywhere">
                        {name ? (
                          <>
                            {t.name} <bdi>{name}</bdi>
                          </>
                        ) : (
                          text.rows.noName
                        )}
                      </span>
                    </span>
                  ),
              )}
            </span>
          </label>
        ))}
      </div>
      <p className="mt-3 text-sm leading-6 text-gray-300">
        {t.help} {t.noAnswer}
      </p>
    </fieldset>
  );
}

/** The number of letters that all texts have at their start. The rest is the
 * difference between the choices. */
function getSameStart([first, ...others]: string[]): number {
  let length = 0;
  while (length < first.length && others.every((other) => other[length] === first[length])) length++;
  return length;
}
