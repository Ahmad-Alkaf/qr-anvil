import { ArabicBulkTool } from "@/components/bulk/arabic-tool";
import { BulkPage } from "@/components/bulk/bulk-page";
import { JsonLd } from "@/components/seo/json-ld";
import { AR_BULK_CONTENT } from "@/lib/bulk/page-content";
import { AR_BULK_METADATA, bulkJsonLd } from "@/lib/bulk/seo";

export const metadata = AR_BULK_METADATA;

export default function ArabicBulkGeneratorPage() {
  return (
    <>
      <JsonLd data={bulkJsonLd("ar")} />
      <BulkPage content={AR_BULK_CONTENT}>
        <ArabicBulkTool />
      </BulkPage>
    </>
  );
}
