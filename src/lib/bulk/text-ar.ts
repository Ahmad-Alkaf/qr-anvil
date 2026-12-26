import { formatNumber } from "@/lib/ar/format";
import { AR_CODES_PATH, AR_SIGN_IN_PATH } from "@/lib/ar/paths";
import { TRACKED_CODES_PER_HOUR } from "@/lib/constants";
import { AR_BULK_PATH } from "./paths";
import type { BulkText } from "./text";

/** The noun after 1, 2, 3 to 10, 11 to 99, and the other numbers. */
type Forms = readonly [one: string, two: string, few: string, many: string, other: string];

const CODES: Forms = ["باركود واحد", "باركودان", "باركودات", "باركودًا", "باركود"];
const ROWS: Forms = ["صف واحد", "صفان", "صفوف", "صفًا", "صف"];
const LABELS: Forms = ["ملصق واحد", "ملصقان", "ملصقات", "ملصقًا", "ملصق"];
const PAGES: Forms = ["صفحة واحدة", "صفحتان", "صفحات", "صفحة", "صفحة"];
const LINKS: Forms = ["رابط واحد", "رابطان", "روابط", "رابطًا", "رابط"];
const TEXTS: Forms = ["نص واحد", "نصان", "نصوص", "نصًا", "نص"];
const OTHERS: Forms = ["باركود آخر", "باركودان آخران", "باركودات أخرى", "باركودًا آخر", "باركود آخر"];
const FILES: Forms = ["ملف واحد", "ملفان", "ملفات", "ملفًا", "ملف"];

const pluralRules = new Intl.PluralRules("ar");
const listFormat = new Intl.ListFormat("ar");

export function countAr(value: number, [one, two, few, many, other]: Forms): string {
  switch (pluralRules.select(value)) {
    case "one":
      return one;
    case "two":
      return two;
    case "few":
      return `${formatNumber(value)} ${few}`;
    case "many":
      return `${formatNumber(value)} ${many}`;
    default:
      return `${formatNumber(value)} ${other}`;
  }
}

/** A Latin text that keeps its direction in an Arabic sentence. */
const ltr = (text: string) => `\u2066${text}\u2069`;
const auto = (text: string) => `\u2068${text}\u2069`;

export const AR_TEXT: BulkText = {
  isRtl: true,
  path: AR_BULK_PATH,
  signInPath: AR_SIGN_IN_PATH,
  codesPath: AR_CODES_PATH,

  list: {
    label: "القائمة",
    help: "كل صف باركود: الاسم، ثم الرابط أو النص. ويمكنك نسخ الخلايا من إكسل أو جداول جوجل ولصقها هنا.",
    placeholder:
      "طاولة 1، https://example.com/menu?table=1\nطاولة 2، https://example.com/menu?table=2\nطاولة 3، https://example.com/menu?table=3",
    openFile: "افتح ملف CSV",
    dropHere: "أفلت الملف هنا",
    numbered: "أنشئ قائمة مرقّمة",
    example: "جرّب مثالًا",
    exampleRows: Array.from(
      { length: 12 },
      (_, index) => `طاولة ${index + 1}، https://example.com/menu?table=${index + 1}`,
    ).join("\n"),
    clear: "امسح",
    undo: "تراجع",
    replaced: "استُبدلت قائمتك.",
    removed: "سجّلت الخروج أو غيّرت الحساب، لذلك أُزيلت القائمة من هذه الصفحة.",
    fileOpened: (name) => `فُتح الملف ${auto(name)}.`,
    fileGuess:
      "لا يحدد هذا الملف ترميز حروفه. راجع الأسماء في الأسفل، وإن وجدت حرفًا خاطئًا فاحفظ الملف بصيغة «CSV UTF-8» ثم افتحه من جديد.",
    fileProblem: {
      "too-large": "حجم الملف أكبر من 1 ميغابايت. افتح ملفًا أصغر.",
      spreadsheet:
        "هذا ملف جدول، وليس CSV. افتحه وانسخ الخلايا ثم ألصقها هنا، أو احفظه بصيغة «CSV UTF-8».",
      "not-text": "هذا ليس ملفًا نصيًا. افتح ملف CSV، أو ألصق القائمة.",
      unreadable: "تعذّر فتح الملف. اختره مرة أخرى، أو ألصق القائمة.",
    },
  },

  numbered: {
    title: "قائمة مرقّمة، للطاولات أو الغرف مثلًا",
    name: "الاسم",
    nameDefault: "طاولة",
    link: "الرابط",
    linkPlaceholder: "https://example.com/menu?table={n}",
    linkHelp: `اكتب ${ltr("{n}")} في مكان الرقم. وبدونه تفتح كل الباركودات الصفحة نفسها.`,
    from: "من",
    to: "إلى",
    wrongRange: "اكتب رقمين، الأصغر أولًا، ولا تزد على 500 صف.",
    add: (value) => `أضف الصفوف (${formatNumber(value)})`,
    firstRow: "الصف الأول:",
    defaults: { from: 1, to: 25 },
  },

  question: {
    link: "أي رابط يفتحه الباركود؟",
    text: "أي نص تريده في الباركود؟",
    example: (rows) =>
      `يمكن قراءة قائمتك بأكثر من طريقة. مثال، ${listFormat.format(rows.map((row) => `الصف ${row}`))}:`,
    name: "الاسم:",
    help: "إجابتك تسري على كل الصفوف.",
  },

  report: {
    codes: ({ links, texts, others }) =>
      `جاهز: ${listFormat.format([
        ...(links > 0 ? [countAr(links, LINKS)] : []),
        ...(texts > 0 ? [countAr(texts, TEXTS)] : []),
        ...(others > 0 ? [countAr(others, links + texts > 0 ? OTHERS : CODES)] : []),
      ])}`,
    wrongRows: (value) => `${countAr(value, ROWS)} بلا باركود`,
    wrongRowsHelp: "صحّح هذه الصفوف في القائمة أو اتركها. بقية الصفوف تعمل.",
    row: (number) => `الصف ${number}`,
    goToRow: (number) => `اذهب إلى الصف ${number} في القائمة`,
    problem: {
      "no-content": "فيه اسم بلا رابط أو نص.",
      "not-a-link": "هذا ليس رابطًا كاملًا.",
      "space-in-link": "في الرابط مسافة.",
      "too-long": "هذا أطول مما يتسع له باركود واحد.",
      "other-column":
        "الرابط ليس في عمود الروابط. إن كانت في الاسم فاصلة فضع الاسم بين علامتي اقتباس (\").",
      "more-cells":
        "في هذا الصف أعمدة أكثر من غيره. إن كانت في النص فاصلة فضع النص بين علامتي اقتباس (\").",
      text: "هذا نص وليس رابطًا.",
      "link-error": "في هذا الرابط خطأ في الكتابة، وسيظهر في الباركود كنص فقط.",
      "link-in-text": "في هذا النص رابط، ولن يفتحه الباركود.",
    },
    repeated: (firstRow) =>
      `مكرر، وهو نفس الصف ${firstRow}. إن أردت أكثر من ملصق للباركود نفسه فاستخدم «عدد النسخ من كل ملصق».`,
    acceptTexts: (value) =>
      value === 1
        ? "استخدم هذا الصف كنص"
        : value === 2
          ? "استخدم هذين الصفين كنصين"
          : `استخدم هذه الصفوف كنصوص (${formatNumber(value)})`,
    acceptHelp: "عندها يعرض الباركود النص ولا يفتح صفحة.",
    joinedRows: (lines) =>
      `علامة اقتباس (") جمعت عدة أسطر من قائمتك في صف واحد (${formatNumber(lines)}). إن كانت صفوفًا مختلفة فاحذف العلامة.`,
    more: (value) => `وغيرها: ${countAr(value, ROWS)}.`,
    tooManyRows: (total, max) =>
      `عدد صفوف القائمة ${formatNumber(total)}، والحد ${max}. لذلك استخدمنا أول ${max} صف فقط.`,
    sameName: "في القائمة صفوف لها الاسم نفسه ومحتوى مختلف. تأكد من أن هذا صحيح.",
    addHttps: (value) =>
      `اعتبر الصفوف التي لا تبدأ بـ ${ltr("https://")} روابط (${formatNumber(value)})`,
    hasHeading: "الصف الأول عناوين الأعمدة",
    reading: "طريقة قراءة القائمة",
    separator: "الفاصل بين الأعمدة",
    separators: {
      tab: "مسافة جدولة (من ملف جدول)",
      semicolon: "فاصلة منقوطة ;",
      comma: "فاصلة إنجليزية ,",
      "arabic-comma": "فاصلة عربية ،",
      none: "لا يوجد: كل صف نص واحد",
    },
    nameColumn: "الاسم",
    contentColumn: "الرابط أو النص",
    noColumn: "بلا اسم",
    column: (number, example) => `العمود ${number}${example ? `: ${auto(example)}` : ""}`,
  },

  rows: {
    title: "ماذا يفتح كل باركود؟",
    noName: "بلا اسم",
    showAll: (value) => `اعرض الكل (${formatNumber(value)})`,
    showLess: "اعرض أقل",
    ready: "قابل للتعديل",
    waiting: "لم يُنشأ بعد",
    refused: "لم يُقبل",
    normal: "عادي",
    text: "نص",
  },

  mode: {
    legend: "نوع الباركودات",
    normal: "باركودات عادية",
    normalHelp: "تفتح روابطك مباشرة، ولا تحتاج إلى حساب.",
    editable: "باركودات قابلة للتعديل",
    editableHelp: "غيّر الرابط بعد الطباعة وشاهد عدد المسحات، بحساب مجاني.",
  },

  editable: {
    checking: "نتحقق من حسابك…",
    signIn: "سجّل الدخول للمتابعة",
    signInHelp: "الحساب مجاني، وستجد قائمتك هنا بعد تسجيل الدخول.",
    loadFailed: "تعذّرت قراءة حسابك الآن. تأكد من الإنترنت، ثم حاول مرة أخرى بعد دقيقة.",
    tryAgain: "حاول مرة أخرى",
    possible: (possible, waiting) =>
      possible === waiting
        ? `يمكن إنشاء باركودات قابلة للتعديل لكل الروابط الآن (${formatNumber(waiting)}).`
        : `يمكن إنشاء ${formatNumber(possible)} من أصل ${formatNumber(waiting)} الآن.`,
    limit: `حد الحساب ${TRACKED_CODES_PER_HOUR} باركودًا جديدًا قابلًا للتعديل في الساعة. عد لاحقًا لبقية الصفوف: الصفوف المكتملة تحتفظ بباركوداتها.`,
    limitReached: `وصلت إلى حد الحساب: ${TRACKED_CODES_PER_HOUR} باركودًا جديدًا قابلًا للتعديل في الساعة. تتحقق الصفحة من جديد كل دقيقة. ويمكنك أيضًا أن تعود لاحقًا بالقائمة نفسها: الصفوف المكتملة تحتفظ بباركوداتها.`,
    alreadyReady: (value) =>
      `في حسابك من هذه القائمة: ${countAr(value, CODES)}. لن يتغيّر شيء فيها.`,
    normalRows: (value) => `صفوف ليس فيها رابط يمكن تغييره، وتبقى عادية: ${formatNumber(value)}.`,
    noLinks: "ليس في هذه القائمة رابط يصلح لباركود قابل للتعديل.",
    create: (value) => `أنشئ الباركودات القابلة للتعديل (${formatNumber(value)})`,
    creating: (done, total) => `ننشئ الباركودات: ${done} من ${total}`,
    allReady: "صارت كل الروابط باركودات قابلة للتعديل. حمّل الملصقات من الأسفل.",
    doneRows: "الصفوف المكتملة:",
    waitingRows: "الصفوف غير المكتملة:",
    refusedRows: "الصفوف التي لم تُقبل:",
    refusedHelp: "راجع روابط هذه الصفوف.",
    stop: {
      offline:
        "انقطع الاتصال. حاول مرة أخرى: الصفوف المكتملة تحتفظ بباركوداتها، ولن يتكرر أي باركود.",
      "signed-out": "انتهت جلسة الدخول. سجّل الدخول مرة أخرى لإنشاء بقية الباركودات.",
      busy: "الطلبات كثيرة على خادمنا الآن. انتظر دقيقة ثم حاول مرة أخرى: الصفوف المكتملة تحتفظ بباركوداتها.",
      server:
        "حدث خطأ عندنا. حاول مرة أخرى: الصفوف المكتملة تحتفظ بباركوداتها، ولن يتكرر أي باركود.",
    },
    filesHaveOnly: (ready, waiting) =>
      `في الملفات ${countAr(ready, CODES)}. وليس فيها ${countAr(waiting, ROWS)} لأن الباركود القابل للتعديل لم يُنشأ بعد.`,
    filesNeedCodes: "أنشئ الباركودات القابلة للتعديل أولًا، ثم حمّلها.",
    openCodes: "افتح باركوداتي",
    changeLater: "تستطيع هناك تغيير أي رابط في أي وقت.",
  },

  design: {
    title: "اللون والشعار",
    color: "لون الباركودات",
    colorCode: "رمز اللون",
    colorProblem: {
      "low-contrast": "هذا اللون فاتح على ورق أبيض، وقد لا تقرأ بعض الجوالات الباركود.",
      inverted: "هذا اللون فاتح على ورق أبيض، وقد لا تقرأ بعض الجوالات الباركود.",
    },
    logo: "الشعار في الوسط",
    addLogo: "أضف شعارك",
    logoHelp: `صورة ${ltr("PNG")} أو ${ltr("JPG")} أو ${ltr("WebP")} حتى 5 ميغابايت`,
    changeLogo: "تغيير",
    removeLogo: "حذف الشعار",
    preparingLogo: "نجهّز الشعار…",
    logoProblem: {
      type: "اختر صورة بصيغة PNG أو JPG أو WebP.",
      size: "حجم الصورة أكبر من 5 ميغابايت. اختر صورة أصغر.",
      unreadable: "تعذّر فتح هذه الصورة. اختر صورة أخرى.",
      "too-detailed": "تفاصيل هذه الصورة كثيرة. اختر صورة أبسط.",
    },
  },

  sheet: {
    title: "صفحة الملصقات",
    paper: "الورق",
    a4: "A4",
    letter: "Letter",
    layout: "عدد الملصقات في الصفحة",
    plainGroup: "ورق عادي، مع خطوط للقص",
    stickerGroup: "ورق ملصقات جاهز",
    layoutOption: ({ width, height, isSticker }, value) =>
      `${countAr(value, LABELS)}، ${toMillimeters(width, isSticker)} × ${toMillimeters(height, isSticker)} مم`,
    copies: "عدد النسخ من كل ملصق",
    names: "اكتب الاسم على الملصق",
    preview: "صفحة الملصقات",
    previewExample: "هذا مثال. ستظهر ملصقاتك هنا.",
    page: (page, value) => `الصفحة ${page} من ${value}`,
    previousPage: "الصفحة السابقة",
    nextPage: "الصفحة التالية",
    tooSmall:
      "بعض الباركودات صغيرة جدًا على هذا الملصق، وقد لا يقرؤها الجوال. اختر ملصقات أكبر، أو باركودات قابلة للتعديل لأن روابطها قصيرة.",
    stickerHelp:
      "قارن المقاس وعدد الملصقات بورق الملصقات عندك. وقد تختلف حوافه قليلًا، لذلك اطبع صفحة واحدة على ورق عادي أولًا، وضعها على ورق الملصقات لتتأكد من مكانها.",
  },

  files: {
    title: "التحميل",
    sheet: "صفحة الملصقات (PDF)",
    sheetDetail: (labels, pages) => `${countAr(labels, LABELS)}، ${countAr(pages, PAGES)}`,
    zip: "كل الصور (ZIP)",
    zipDetail: (value) => `${countAr(value, FILES)} بأسماء قائمتك، مع جدول بها`,
    format: "صيغة الصور",
    formats: { png: "PNG", svg: "SVG" },
    working: (done, total) => `الباركود ${done} من ${total}`,
    checking: "نتحقق من باركوداتك…",
    cancel: "إيقاف",
    empty: "أضف قائمتك أولًا.",
    needAnswer: "أجب عن السؤال عن قائمتك أولًا.",
    noCodes: "لا يوجد باركود لأي صف حتى الآن. راجع صفوف قائمتك.",
    sheetDone:
      "بدأ التحميل. اطبع بالمقاس الفعلي (100%)، وجرّب باركودًا واحدًا بكاميرا الجوال قبل طباعة كل الصفحات.",
    zipDone: "بدأ التحميل. جرّب باركودًا واحدًا بكاميرا الجوال قبل طباعتها كلها.",
    stopped: {
      failed: "لم يُنشأ الملف. حاول مرة أخرى. وقد يساعدك في الجوال تقليل الصفوف أو شعار أصغر.",
      canceled: "توقف العمل، ولم يُنشأ ملف.",
      changed: "غيّرت القائمة أو أحد الإعدادات، فتوقف إنشاء الملف. حمّله مرة أخرى.",
      "not-checked":
        "تعذّر التحقق من باركوداتك القابلة للتعديل الآن، ولم يُنشأ ملف. تأكد من الإنترنت، ثم حاول مرة أخرى بعد دقيقة.",
    },
    lostRows: "لم يُنشأ ملف. حُذفت الباركودات القابلة للتعديل لهذه الصفوف أو تغيّرت:",
    lostHelp: "أنشئها من جديد في الخطوة 2، أو حمّل الملفات بدونها.",
    tooManyLabels: (max) =>
      `يتسع الملف الواحد إلى ${formatNumber(max)} ملصق. قلّل عدد النسخ، أو اطبع الملف أكثر من مرة.`,
    sheetName: "ملصقات-باركود",
    zipName: "باركودات",
    headings: { file: "الملف", name: "الاسم", content: "المحتوى", shortLink: "الرابط القصير" },
  },
};

/** The exact size only for a sticker, because the user compares it. */
function toMillimeters(value: number, isExact: boolean): string {
  return isExact ? String(Math.round(value * 10) / 10) : formatNumber(Math.round(value));
}
