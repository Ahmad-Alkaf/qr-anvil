import type { ReactNode } from "react";
import type { BulkPageContent } from "@/lib/bulk/page-content";
import { cn } from "@/lib/utils";

interface BulkPageProps {
  content: BulkPageContent;
  /** The heading font has no Arabic letters. */
  headingClassName?: string;
  /** The link to the page in the other language, if the header has none. */
  languageLink?: ReactNode;
  children: ReactNode;
}

/** The page of both languages: the tool first, then the steps and the
 * questions. */
export function BulkPage({
  content,
  headingClassName,
  languageLink,
  children,
}: BulkPageProps) {
  return (
    <>
      <section
        aria-labelledby="bulk-heading"
        className="bg-gray-950 px-3 pb-14 pt-6 sm:px-6 sm:pt-12 lg:px-8"
      >
        <div className="mx-auto max-w-6xl">
          <div className="px-1 sm:text-center">
            <h1
              id="bulk-heading"
              className={cn(
                "text-3xl font-bold leading-tight text-white sm:text-5xl sm:leading-tight",
                headingClassName,
              )}
            >
              {content.heading}
            </h1>
            <p className="mt-3 text-base leading-7 text-gray-300 sm:mx-auto sm:mt-4 sm:max-w-3xl sm:text-lg sm:leading-8">
              {content.intro}
            </p>
            {languageLink}
          </div>
          <div className="mt-6 sm:mt-10">{children}</div>
        </div>
      </section>

      <section aria-labelledby="bulk-steps-heading" className="px-4 py-14 sm:px-6">
        <div className="mx-auto max-w-5xl">
          <h2
            id="bulk-steps-heading"
            className={cn(
              "text-center text-2xl font-bold text-white sm:text-3xl",
              headingClassName,
            )}
          >
            {content.stepsHeading}
          </h2>
          <ol className="mt-8 grid gap-4 md:grid-cols-3">
            {content.steps.map(({ title, text }, index) => (
              <li key={title} className="rounded-2xl border border-gray-800 bg-gray-900 p-5">
                <h3 className="text-lg font-semibold text-white">
                  {index + 1}. {title}
                </h3>
                <p className="mt-3 text-base leading-7 text-gray-300">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-labelledby="bulk-faq-heading" className="bg-gray-900/50 px-4 py-14 sm:px-6">
        <div className="mx-auto max-w-3xl">
          <h2
            id="bulk-faq-heading"
            className={cn(
              "text-center text-2xl font-bold text-white sm:text-3xl",
              headingClassName,
            )}
          >
            {content.faqHeading}
          </h2>
          <div className="mt-8 divide-y divide-gray-800 border-y border-gray-800">
            {content.faqs.map(({ q, a }) => (
              <details key={q} className="group">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 text-base font-semibold text-white focus-visible:outline-2 focus-visible:outline-primary-light [&::-webkit-details-marker]:hidden">
                  <h3>{q}</h3>
                  <span
                    aria-hidden="true"
                    className="text-xl leading-none text-primary transition-transform group-open:rotate-45"
                  >
                    +
                  </span>
                </summary>
                <p className="pb-5 text-base leading-7 text-gray-300">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
