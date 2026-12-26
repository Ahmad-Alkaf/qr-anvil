import type { ColorProblem } from "./colors";
import type { FormProblem } from "./form";
import { FULL_NUMBER_EXAMPLE } from "./phone";
import type { LogoProblem } from "@/lib/logo-image";
import {
  getRenderErrorCause,
  type RenderErrorCause,
  type RenderErrorContext,
} from "@/lib/qr-styling-options";

export const FORM_PROBLEM_TEXT: Record<FormProblem, string> = {
  "not-a-link":
    "هذا ليس رابطًا كاملًا. اكتبه مثل: example.com. وإن أردت باركودًا لنص عادي فاختر «نص» في الأعلى.",
  "text-with-link": "لصقت نصًا فيه رابط. نحتاج إلى الرابط وحده.",
  "account-name": "هذا اسم حساب، وليس رابطًا. ألصق رابط الحساب كاملًا.",
  "file-name":
    "هذا اسم ملف، وليس رابطًا. اضغط «عندك ملف PDF أو صورة؟» في الأسفل لتعرف كيف تحصل على رابط له.",
  "too-long": "المحتوى أطول مما يتسع له باركود واحد. اختصره.",
  "own-short-link":
    "هذا رابط باركود قابل للتعديل من QR Anvil. اكتب الرابط الذي تريد أن يفتحه الباركود.",
  "wifi-password-missing":
    "اكتب كلمة مرور الشبكة، أو اختر «بدون كلمة مرور» إن كانت الشبكة مفتوحة.",
  "wifi-password-short": "كلمة مرور الواي فاي لا تقل عن 8 أحرف. تأكد منها.",
  "wifi-password-letters":
    "كلمة مرور الواي فاي لا تقبل إلا الأحرف الإنجليزية والأرقام والرموز. راجعها.",
  "phone-without-country-code": `هذا الرقم غير صحيح. اكتبه كاملًا مع رمز الدولة، مثل: \u2066${FULL_NUMBER_EXAMPLE}\u2069.`,
  "phone-invalid": "هذا الرقم غير صحيح. اكتبه بالأرقام فقط، مثل: 0501234567.",
};

/** In place of the text for "account-name", when some services have such names. */
export const ACCOUNT_SERVICE_TEXT = "هذا اسم حساب، وليس رابطًا. اختر التطبيق:";

export const COLOR_PROBLEM_TEXT: Record<ColorProblem, string> = {
  "low-contrast":
    "اللونان متقاربان، وقد لا تقرأ الكاميرا الباركود. اختر لونًا أغمق للرسم أو لونًا أفتح للخلفية.",
  inverted:
    "الرسم أفتح من الخلفية، وبعض الجوالات لا تقرأ هذا الشكل. الأفضل رسم غامق على خلفية فاتحة.",
};

export const LOGO_PROBLEM_TEXT: Record<LogoProblem, string> = {
  type: "اختر صورة بصيغة PNG أو JPG أو WebP.",
  size: "حجم الصورة أكبر من 5 ميغابايت. اختر صورة أصغر.",
  unreadable: "تعذّر فتح هذه الصورة. اختر صورة أخرى.",
  "too-detailed": "تفاصيل هذه الصورة كثيرة. اختر صورة أبسط أو أصغر.",
};

const RENDER_ERROR_TEXT: Record<RenderErrorCause, string> = {
  "saved-content-too-long": "المحتوى المحفوظ أطول مما يتسع له باركود واحد.",
  "too-long-with-logo":
    "المحتوى طويل على باركود فيه شعار. اختصره، أو احذف الشعار واختر مقاومة تلف أقل.",
  "too-long-at-level":
    "المحتوى طويل على مقاومة التلف المختارة. اختصره، أو اختر مقاومة أقل من «الألوان والشكل والشعار».",
  "too-long": "المحتوى أطول مما يتسع له باركود واحد. اختصره.",
  "logo-failed": "تعذّر رسم الباركود بهذا الشعار. اختر صورة أخرى.",
  "saved-logo-failed": "تعذّر رسم الشعار المحفوظ لهذا الباركود.",
};

/** The PDF part loads at the first use. Each browser and the bundler have their
 * own error for a script that does not load. */
export function isLoadError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === "ChunkLoadError" ||
      /load chunk|imported module|module script/i.test(error.message))
  );
}

export function describeRenderError(error: unknown, context: RenderErrorContext): string {
  if (isLoadError(error)) return describeApiError(null);
  const cause = getRenderErrorCause(error, context);
  return cause ? RENDER_ERROR_TEXT[cause] : "تعذّر إنشاء الباركود. حاول مرة أخرى.";
}

/** The API answers in English, so the Arabic pages use only the status. Null
 * is a request without an answer. */
export function describeApiError(status: number | null): string {
  if (status === null) return "تعذّر الاتصال. تأكد من الإنترنت ثم حاول مرة أخرى.";
  if (status === 401) return "انتهت جلسة الدخول. سجّل الدخول مرة أخرى.";
  if (status === 404) return "لم نجد هذا الباركود. ربما حُذف.";
  if (status === 429) return "أرسلت طلبات كثيرة في وقت قصير. انتظر قليلًا ثم حاول مرة أخرى.";
  if (status === 400) return "لم يُقبل هذا المحتوى. راجع الرابط ثم حاول مرة أخرى.";
  return "حدث خطأ عندنا. حاول مرة أخرى بعد قليل.";
}
