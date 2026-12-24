const listClass = "mt-1 list-decimal space-y-1 ps-5";

/** The way to a code for a file. The names in « » are the Arabic labels of
 * Google Drive, and the app has other ones than the page on a computer:
 * https://support.google.com/drive/answer/2494822?hl=ar */
export function FileHelp({ hasEditableTip }: { hasEditableTip?: boolean }) {
  return (
    <details className="group mt-1 text-sm leading-6 text-gray-300">
      <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-2 rounded-lg font-medium text-gray-200 hover:text-white focus-visible:outline-2 focus-visible:outline-primary-light [&::-webkit-details-marker]:hidden">
        <span
          aria-hidden="true"
          className="text-lg leading-none text-primary transition-transform group-open:rotate-45"
        >
          +
        </span>
        عندك ملف PDF أو صورة؟
      </summary>
      <ol className={`${listClass} hidden pointer-coarse:block`}>
        <li>ارفع الملف إلى تطبيق Google Drive.</li>
        <li>اضغط النقاط الثلاث بجانب الملف، ثم «إدارة أذونات الوصول».</li>
        <li>غيّر «الوصول العام» إلى «أي شخص لديه الرابط».</li>
        <li>انسخ رابط الملف، ثم ألصقه هنا.</li>
      </ol>
      <ol className={`${listClass} pointer-coarse:hidden`}>
        <li>ارفع الملف إلى Google Drive.</li>
        <li>افتح «مشاركة»، ومن «الوصول العام» اختر «أي شخص لديه الرابط».</li>
        <li>اضغط «نسخ الرابط»، ثم ألصقه هنا.</li>
      </ol>
      {hasEditableTip && (
        <p className="mt-2">إذا كان الملف سيتغيّر لاحقًا، فاختر «باركود قابل للتعديل».</p>
      )}
    </details>
  );
}
