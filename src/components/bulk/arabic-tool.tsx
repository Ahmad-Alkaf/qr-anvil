"use client";

import { AR_TEXT } from "@/lib/bulk/text-ar";
import { BulkTool } from "./bulk-tool";

/** The text has functions, which a server page cannot give to the tool. */
export function ArabicBulkTool() {
  return <BulkTool text={AR_TEXT} />;
}
