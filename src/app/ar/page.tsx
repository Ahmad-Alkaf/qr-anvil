import { ArabicGenerator } from "@/components/ar/generator/generator";
import { JsonLd } from "@/components/seo/json-ld";
import { AR_COMPARISON, AR_FAQS, AR_HEADING, AR_INTRO, AR_STEPS } from "@/lib/ar/content";
import { AR_HOME_METADATA, arabicHomeJsonLd } from "@/lib/ar/seo";

export const metadata = AR_HOME_METADATA;

export default function ArabicHomePage() {
  return (
    <>
      <JsonLd data={arabicHomeJsonLd()} />

      <section
        aria-labelledby="hero-heading"
        className="bg-linear-to-bl from-gray-950 via-gray-900 to-gray-950 px-4 pb-16 pt-6 sm:px-6 sm:pt-14"
      >
        <div className="mx-auto max-w-2xl text-center">
          <h1
            id="hero-heading"
            className="text-3xl font-bold leading-tight text-white sm:text-5xl sm:leading-tight"
          >
            {AR_HEADING}
          </h1>
          <p className="mt-3 text-base leading-7 text-gray-300 sm:mt-5 sm:text-lg sm:leading-8">
            {AR_INTRO}
          </p>
        </div>
        <div className="mx-auto mt-6 max-w-4xl rounded-2xl border border-gray-800 bg-gray-900 p-4 shadow-xl sm:mt-10 sm:p-8">
          <ArabicGenerator />
        </div>
      </section>

      <section aria-labelledby="steps-heading" className="px-4 py-14 sm:px-6">
        <div className="mx-auto max-w-5xl">
          <h2
            id="steps-heading"
            className="text-center text-2xl font-bold text-white sm:text-3xl"
          >
            كيف تحوّل الرابط إلى باركود؟
          </h2>
          <ol className="mt-8 grid gap-4 md:grid-cols-3">
            {AR_STEPS.map(({ title, description }, index) => (
              <li key={title} className="rounded-2xl border border-gray-800 bg-gray-900 p-5">
                <h3 className="flex items-center gap-3 text-lg font-semibold text-white">
                  <span
                    aria-hidden="true"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-base"
                  >
                    {index + 1}
                  </span>
                  {title}
                </h3>
                <p className="mt-3 text-base leading-7 text-gray-300">{description}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-labelledby="compare-heading" className="bg-gray-900/50 px-4 py-14 sm:px-6">
        <div className="mx-auto max-w-4xl">
          <h2
            id="compare-heading"
            className="text-center text-2xl font-bold text-white sm:text-3xl"
          >
            باركود عادي أم قابل للتعديل؟
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-center text-base leading-7 text-gray-300">
            طبعت القائمة ثم تغيّر رابطها؟ مع الباركود القابل للتعديل تكتب الرابط الجديد في
            حسابك، ويبقى الباركود المطبوع كما هو.
          </p>
          <div className="mt-8 overflow-hidden rounded-2xl border border-gray-800">
            <table className="w-full table-fixed text-start text-sm leading-6 sm:text-base">
              <thead className="bg-gray-800 text-white">
                <tr>
                  <td className="p-3 sm:p-4" />
                  <th scope="col" className="p-3 text-start font-semibold sm:p-4">
                    عادي
                  </th>
                  <th scope="col" className="p-3 text-start font-semibold sm:p-4">
                    قابل للتعديل
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800 bg-gray-900 text-gray-300">
                {AR_COMPARISON.map(({ question, normal, editable }) => (
                  <tr key={question} className="align-top">
                    <th scope="row" className="p-3 text-start font-medium text-white sm:p-4">
                      {question}
                    </th>
                    <td className="p-3 sm:p-4">{normal}</td>
                    <td className="p-3 sm:p-4">{editable}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section aria-labelledby="faq-heading" className="px-4 py-14 sm:px-6">
        <div className="mx-auto max-w-3xl">
          <h2
            id="faq-heading"
            className="text-center text-2xl font-bold text-white sm:text-3xl"
          >
            أسئلة عن الباركود
          </h2>
          <div className="mt-8 space-y-3">
            {AR_FAQS.map(({ q, a }) => (
              <details
                key={q}
                className="group rounded-2xl border border-gray-800 bg-gray-900"
              >
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 rounded-2xl px-5 py-3 text-base font-semibold text-white focus-visible:outline-2 focus-visible:outline-primary-light [&::-webkit-details-marker]:hidden">
                  <h3>{q}</h3>
                  <span
                    aria-hidden="true"
                    className="text-xl leading-none text-primary transition-transform group-open:rotate-45"
                  >
                    +
                  </span>
                </summary>
                <p className="px-5 pb-5 text-base leading-7 text-gray-300">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
