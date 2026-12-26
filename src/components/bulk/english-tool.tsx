"use client";

import { EN_TEXT } from "@/lib/bulk/text-en";
import { BulkTool } from "./bulk-tool";

/** The text has functions, which a server page cannot give to the tool. */
export function EnglishBulkTool() {
  return <BulkTool text={EN_TEXT} />;
}
