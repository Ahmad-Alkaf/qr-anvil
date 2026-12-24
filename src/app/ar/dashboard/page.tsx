import { redirect } from "next/navigation";
import { AR_CODES_PATH } from "@/lib/ar/paths";

/** The Arabic account has one page: the list of the codes. */
export default function ArabicDashboardPage() {
  redirect(AR_CODES_PATH);
}
