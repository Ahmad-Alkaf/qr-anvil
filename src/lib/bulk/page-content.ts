/** The text around the tool, for the pages and for search engines. */
export interface BulkPageContent {
  title: string;
  description: string;
  heading: string;
  intro: string;
  stepsHeading: string;
  steps: readonly { title: string; text: string }[];
  faqHeading: string;
  faqs: { q: string; a: string }[];
}

export const EN_BULK_CONTENT: BulkPageContent = {
  title: "Bulk QR Code Generator: Make QR Codes from a List or CSV",
  description:
    "Paste a list or open a CSV file and get one named QR code for each row, on label sheets to print and as pictures in a ZIP file. Free, with no account.",
  heading: "Bulk QR Code Generator",
  intro:
    "Paste a list of names and links, and get one QR code for each row: on a label sheet to print, and as pictures in one ZIP file. Free, with no account.",
  stepsHeading: "How to make many QR codes at one time",
  steps: [
    {
      title: "Add your list",
      text: "Copy the cells from your spreadsheet and paste them, open a CSV file, or make a numbered list for tables or rooms. Each row has a name, and a link or a text.",
    },
    {
      title: "Choose the codes and the labels",
      text: "Direct codes open your links and need no account. Tracked codes let you change a link after you print. Then choose how many labels go on a page.",
    },
    {
      title: "Print, and scan one code",
      text: "Download the label sheet, and print it at “Actual size” or 100 %. Scan one code with your phone before you print all pages.",
    },
  ],
  faqHeading: "Questions about QR codes from a list",
  faqs: [
    {
      q: "Can I use a list from Excel or Google Sheets?",
      a: "Yes. Select the cells, copy them, and paste them in the list field. You can also save the sheet as a CSV file and open that file here. An Excel file (.xlsx) does not open on this page.",
    },
    {
      q: "How many QR codes can I make at one time?",
      a: "One list can have 500 rows. For more codes, make a second list.",
    },
    {
      q: "Can I print the codes on sticker sheets?",
      a: "Yes, when your sheet has one of the label sizes in “Labels on a page”, for example 21 labels of 63.5 × 38.1 mm on A4. The edges of a sheet can be a little different, so print one page on normal paper at “Actual size” or 100 % first, and hold it against your sticker sheet. For normal paper there are layouts with lines to cut.",
    },
    {
      q: "Can I change a link after I print the labels?",
      a: "Yes, with Tracked codes. Sign in with a free account, make the codes Tracked, and change each link in your list of QR codes at any time. A Direct code always opens the link that is in it.",
    },
    {
      q: "Does QR Anvil get my list?",
      a: "Not for Direct codes: your browser makes the files, and the names and links stay in it. For Tracked codes, QR Anvil saves the names and the links in your account, because each scan must find the correct link.",
    },
  ],
};

export const AR_BULK_CONTENT: BulkPageContent = {
  title: "إنشاء باركود متعدد من قائمة أو ملف CSV مجانًا",
  description:
    "ألصق قائمة أو افتح ملف CSV، واحصل على باركود (QR) باسم كل صف: على صفحات ملصقات جاهزة للطباعة، وكصور في ملف ZIP واحد. مجانًا وبدون تسجيل.",
  heading: "إنشاء عدة باركودات دفعة واحدة",
  intro:
    "ألصق قائمة بالأسماء والروابط، واحصل على باركود (QR) لكل صف: على صفحة ملصقات للطباعة، وكصور في ملف ZIP واحد. مجانًا وبدون تسجيل.",
  stepsHeading: "كيف تنشئ عدة باركودات دفعة واحدة؟",
  steps: [
    {
      title: "أضف قائمتك",
      text: "انسخ الخلايا من ملف الجدول وألصقها، أو افتح ملف CSV، أو أنشئ قائمة مرقّمة للطاولات أو الغرف. في كل صف اسم، ثم رابط أو نص.",
    },
    {
      title: "اختر النوع والملصقات",
      text: "الباركود العادي يفتح رابطك ولا يحتاج إلى حساب، والقابل للتعديل تغيّر رابطه بعد الطباعة. ثم اختر عدد الملصقات في الصفحة.",
    },
    {
      title: "اطبع وجرّب",
      text: "حمّل صفحة الملصقات واطبعها بالمقاس الفعلي (100%). وجرّب باركودًا واحدًا بكاميرا الجوال قبل طباعة كل الصفحات.",
    },
  ],
  faqHeading: "أسئلة عن إنشاء الباركود من قائمة",
  faqs: [
    {
      q: "هل أستطيع استخدام قائمة من إكسل أو جداول جوجل؟",
      a: "نعم. حدد الخلايا وانسخها ثم ألصقها في حقل القائمة. ويمكنك أيضًا حفظ الجدول كملف CSV ثم فتحه هنا. أما ملف إكسل نفسه (xlsx) فلا يُفتح في هذه الصفحة.",
    },
    {
      q: "كم باركودًا أنشئ في المرة الواحدة؟",
      a: "تتسع القائمة الواحدة إلى 500 صف. وإن أردت أكثر فأنشئ قائمة ثانية.",
    },
    {
      q: "هل أطبع الباركودات على ورق ملصقات جاهز؟",
      a: "نعم، إن كان مقاس ملصقاتك من المقاسات الموجودة في «عدد الملصقات في الصفحة»، مثل 21 ملصقًا بمقاس 63.5 × 38.1 مم على ورق A4. وقد تختلف حواف الورق قليلًا، لذلك اطبع صفحة واحدة على ورق عادي بالمقاس الفعلي (100%) أولًا وضعها على ورق الملصقات. وللورق العادي مقاسات مع خطوط للقص.",
    },
    {
      q: "هل أغيّر الرابط بعد طباعة الملصقات؟",
      a: "نعم، مع الباركود القابل للتعديل. سجّل الدخول بحساب مجاني وأنشئ الباركودات القابلة للتعديل، ثم غيّر رابط أي باركود من «باركوداتي» في أي وقت. أما الباركود العادي فيفتح دائمًا الرابط الموجود فيه.",
    },
    {
      q: "هل تصل قائمتي إلى QR Anvil؟",
      a: "لا، مع الباركود العادي: متصفحك هو الذي ينشئ الملفات، وتبقى الأسماء والروابط فيه. أما الباركود القابل للتعديل فنحفظ اسمه ورابطه في حسابك، لأن كل مسحة تحتاج إلى الرابط الصحيح.",
    },
  ],
};
