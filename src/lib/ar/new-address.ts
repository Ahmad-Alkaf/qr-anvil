import { isOwnShortLink, MAX_DESTINATION_LENGTH } from "@/lib/qr";
import { parseLink } from "./link";
import { FORM_PROBLEM_TEXT } from "./messages";

/** Reads the new address of an editable code, or tells what is wrong. */
export function readNewAddress(input: string): { address: string } | { error: string } {
  // An edited address can be longer than the content of a new code.
  const link = parseLink(input, MAX_DESTINATION_LENGTH);
  if (link.status === "empty") return { error: "اكتب الرابط الجديد." };
  if (link.status === "ok") {
    return isOwnShortLink(link.address)
      ? { error: FORM_PROBLEM_TEXT["own-short-link"] }
      : { address: link.address };
  }
  switch (link.problem) {
    case "not-a-link":
      return { error: "هذا ليس رابطًا كاملًا. اكتبه مثل: example.com." };
    case "too-long":
      return { error: "هذا الرابط طويل جدًا. استخدم رابطًا أقصر." };
    default:
      return { error: FORM_PROBLEM_TEXT[link.problem] };
  }
}
