import type { PageLanguage } from "@/lib/accept-language";
import { AR_HOME_PATH } from "@/lib/ar/paths";
import { SITE_NAME, SITE_URL } from "@/lib/constants";

/** The reader scanned the code of another person, so the text says whom to ask. */
const PAGES = {
  en: {
    direction: "ltr",
    title: "QR code not found",
    heading: "This QR code is no longer active",
    text: "It was deleted, or its address is wrong. Ask the person or business that gave you the code for the correct link.",
    link: `Create your own QR code with ${SITE_NAME}`,
    href: SITE_URL,
  },
  ar: {
    direction: "rtl",
    title: "الباركود غير موجود",
    heading: "هذا الباركود لم يعد يعمل",
    text: "ربما حذفه صاحبه، أو كان رابطه غير صحيح. اطلب الرابط الصحيح ممن أعطاك الباركود.",
    link: `أنشئ باركودك مجانًا في <bdi>${SITE_NAME}</bdi>`,
    href: `${SITE_URL}${AR_HOME_PATH}`,
  },
} as const;

/** A small page without other files, for a deleted or unknown code. */
export function getNotFoundHtml(language: PageLanguage): string {
  const { direction, title, heading, text, link, href } = PAGES[language];
  return `<!doctype html>
<html lang="${language}" dir="${direction}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${title} | ${SITE_NAME}</title>
<style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,sans-serif;line-height:1.7;background:#030712;color:#e5e7eb;text-align:center;padding:24px}
div{max-width:30rem}h1{font-size:1.5rem;line-height:1.4;margin:0 0 12px}p{color:#d1d5db;margin:0 0 20px}a{display:inline-block;padding:12px;color:#d9713c;font-size:.875rem;text-decoration:none}a:hover{text-decoration:underline}</style></head>
<body><div><h1>${heading}</h1><p>${text}</p><a href="${href}">${link}</a></div></body></html>`;
}
