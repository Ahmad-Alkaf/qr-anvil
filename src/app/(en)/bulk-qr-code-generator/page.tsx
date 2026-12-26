import { BulkPage } from "@/components/bulk/bulk-page";
import { EnglishBulkTool } from "@/components/bulk/english-tool";
import { JsonLd } from "@/components/seo/json-ld";
import { EN_BULK_CONTENT } from "@/lib/bulk/page-content";
import { AR_BULK_PATH } from "@/lib/bulk/paths";
import { bulkJsonLd, EN_BULK_METADATA } from "@/lib/bulk/seo";

export const metadata = EN_BULK_METADATA;

export default function BulkGeneratorPage() {
  return (
    <>
      <JsonLd data={bulkJsonLd("en")} />
      <BulkPage
        content={EN_BULK_CONTENT}
        headingClassName="font-heading"
        languageLink={
          // A plain link: the other language has its own root layout.
          <a
            href={AR_BULK_PATH}
            lang="ar"
            hrefLang="ar"
            dir="rtl"
            className="inline-flex min-h-11 items-center text-base text-gray-300 underline underline-offset-4 hover:text-white"
          >
            هذه الصفحة بالعربية
          </a>
        }
      >
        <EnglishBulkTool />
      </BulkPage>
    </>
  );
}
