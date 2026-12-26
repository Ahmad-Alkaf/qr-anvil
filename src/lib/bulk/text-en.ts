import { TRACKED_CODES_PER_HOUR } from "@/lib/constants";
import { BULK_PATH } from "./paths";
import type { BulkText } from "./text";

const format = new Intl.NumberFormat("en");

const listFormat = new Intl.ListFormat("en");

/** "1 code", "25 codes". */
function count(value: number, one: string, more = `${one}s`): string {
  return `${format.format(value)} ${value === 1 ? one : more}`;
}

export const EN_TEXT: BulkText = {
  isRtl: false,
  path: BULK_PATH,
  signInPath: "/sign-in",
  codesPath: "/dashboard/qr-codes",

  list: {
    label: "Your list",
    help: "One row for each code: the name, then the link or the text. You can copy the cells from Excel or Google Sheets.",
    placeholder:
      "Table 1, https://example.com/menu?table=1\nTable 2, https://example.com/menu?table=2\nTable 3, https://example.com/menu?table=3",
    openFile: "Open a CSV file",
    dropHere: "Drop the file here",
    numbered: "Make a numbered list",
    example: "Try an example",
    exampleRows: Array.from(
      { length: 12 },
      (_, index) => `Table ${index + 1}, https://example.com/menu?table=${index + 1}`,
    ).join("\n"),
    clear: "Clear",
    undo: "Undo",
    replaced: "Your list was replaced.",
    cleared: "The list is empty now.",
    restored: "The change is undone.",
    linksShown: "The cells had links behind the words. The list now shows the links.",
    linksLost:
      "The text that you pasted has links behind the words, but the list did not get them. Paste the links themselves.",
    removed: "Your session ended or you changed the account, so the list was removed from this page.",
    fileOpened: (name) => `${name} is open.`,
    fileGuess:
      "This file does not say which letters it uses. Check the names below. If a letter is wrong, save the file as “CSV UTF-8” and open it again.",
    fileProblem: {
      "too-large": "This file is larger than 1 MB. Open a smaller file.",
      spreadsheet:
        "This is a spreadsheet file. Open it, copy the cells, and paste them here. Or save it as “CSV UTF-8”.",
      "not-text": "This is not a text file. Open a CSV file, or paste the list.",
      unreadable: "The file does not open. Choose it again, or paste the list.",
      empty: "This file is empty. Your list did not change.",
    },
  },

  numbered: {
    title: "Numbered list, for example for tables or rooms",
    name: "Name",
    nameDefault: "Table",
    link: "Link",
    linkPlaceholder: "https://example.com/menu?table={n}",
    linkHelp: "Write {n} where the number goes. Without it, all codes open the same page.",
    from: "From",
    to: "To",
    wrongRange: "Give two numbers, the smaller one first, for at most 500 rows.",
    add: (value) => `Add ${count(value, "row")}`,
    firstRow: "First row:",
    defaults: { from: 1, to: 25 },
  },

  question: {
    link: "Which address must the code open?",
    text: "Which text must the code have?",
    example: (rows) =>
      `Your list can have more than one meaning. For example, ${listFormat.format(rows.map((row) => `row ${row}`))}:`,
    name: "Name:",
    help: "Your answer is for all rows.",
    noAnswer:
      "If no answer is correct, copy the cells from Excel or Google Sheets and paste them here, or put the text of each cell in quotes: \"Hello, Sara\".",
  },

  report: {
    codes: ({ links, texts, others }) => {
      const parts = [
        ...(links > 0 ? [count(links, "link")] : []),
        ...(texts > 0 ? [count(texts, "text")] : []),
        ...(others > 0 ? [count(others, links + texts > 0 ? "other code" : "code")] : []),
      ];
      return `${listFormat.format(parts)} ${links + texts + others === 1 ? "is" : "are"} ready`;
    },
    wrongRows: (value) =>
      value === 1 ? "1 row has no code" : `${format.format(value)} rows have no code`,
    wrongRowsHelp: (value) =>
      value === 1
        ? "Correct this row in the list, or leave it out. The other rows work."
        : "Correct these rows in the list, or leave them out. The other rows work.",
    row: (number) => `Row ${number}`,
    goToRow: (number) => `Go to row ${number} in the list`,
    problem: {
      "no-content": "It has a name, but no link or text.",
      "not-a-link": "This is not a complete link.",
      "space-in-link": "The link has a space in it.",
      "too-long": "This is too long for one QR code.",
      "other-column":
        "The link is not in the column of the links. If the name has a comma, put the name in quotes: \"Table 9, garden\".",
      "more-cells":
        "This row has more columns than the others. If the text has a comma, put the text in quotes.",
      text: "This is a text, not a link.",
      "link-error": "This link has a typing error. The code would only show it as a text.",
      "short-number":
        "A spreadsheet made this number shorter, and some digits are missing. Set the format of the cells to “Number”, and copy them again.",
      "link-in-text": "This text has a link in it. The code would not open the link.",
    },
    repeated: (firstRow) =>
      `The same as row ${firstRow}. For more labels of one code, use “Copies of each label”.`,
    acceptTexts: (value) =>
      value === 1 ? "Use this row as a text" : `Use these ${format.format(value)} rows as texts`,
    acceptHelp: "The code then shows the text, and it opens no page.",
    joinedRows: (lines) =>
      `A quote (") joins ${format.format(lines)} lines of your list to one row. If they are different rows, delete the quote.`,
    more: (value) => `And ${count(value, "more row")}.`,
    tooManyRows: (total, max) =>
      `The list has ${format.format(total)} rows. One list can have ${max}, so only the first ${max} rows are used.`,
    sameName: "Some rows have the same name and different content. Check that this is correct.",
    sameText: (value) =>
      `The codes show the same text: “${value}”. If it is a word with a link behind it, put the link in the list.`,
    addHttps: (value) =>
      value === 1
        ? "Open 1 row without “https://” as a link"
        : `Open ${format.format(value)} rows without “https://” as links`,
    hasHeading: "The first row is a heading",
    reading: "How the list is read",
    separator: "Between the columns",
    separators: {
      tab: "Tab (from a spreadsheet)",
      semicolon: "Semicolon ;",
      comma: "Comma ,",
      "arabic-comma": "Arabic comma ،",
      none: "Nothing: each row is one text",
    },
    noColumn: "No name",
    change: "Change",
    nameOnLabel: "Name on the label",
    codeOpens: "The code opens",
    codeShows: "The code shows",
    column: (number, example) => `Column ${number}${example ? `: ${example}` : ""}`,
  },

  rows: {
    title: "What each code opens",
    noName: "No name",
    showAll: (value) => `Show all ${format.format(value)}`,
    showLess: "Show less",
    ready: "Tracked",
    waiting: "Not yet",
    undecided: "Needs your choice",
    refused: "Not accepted",
    normal: "Direct",
    text: "Text",
  },

  mode: {
    legend: "Type of the codes",
    normal: "Direct codes",
    normalHelp: "They open your links directly. You need no account.",
    editable: "Tracked codes",
    editableHelp: "Change a link after you print, and see the scans. With a free account.",
  },

  editable: {
    checking: "Checking your account…",
    signIn: "Sign in to continue",
    signInHelp: "It is free. Your list comes back after you sign in.",
    loadFailed: "We cannot read your account now. Check your connection, and try again in one minute.",
    tryAgain: "Try again",
    possible: (possible, waiting) =>
      possible === waiting
        ? waiting === 1
          ? "The link can become a Tracked code now."
          : `All ${format.format(waiting)} links can become Tracked codes now.`
        : `${format.format(possible)} of the ${format.format(waiting)} links can become Tracked codes now.`,
    limit: `An account can make ${TRACKED_CODES_PER_HOUR} new Tracked codes in one hour. Come back for the other rows: the rows that are done keep their codes.`,
    limitReached: `You have used the ${TRACKED_CODES_PER_HOUR} new Tracked codes for this hour. This page checks again each minute. You can also come back later with the same list: the rows that are done keep their codes.`,
    alreadyReady: (value) =>
      value === 1
        ? "1 row is a Tracked code of your account. It keeps its code."
        : `${format.format(value)} rows are Tracked codes of your account. They keep their codes.`,
    normalRows: (value) =>
      value === 1
        ? "1 row has no link that can change. It stays a Direct code."
        : `${format.format(value)} rows have no link that can change. They stay Direct codes.`,
    noLinks: "This list has no link that can become a Tracked code.",
    create: (value) => `Make ${count(value, "Tracked code")}`,
    creating: (done, total) => `Making the codes: ${done} of ${total}`,
    allReady: "All links are Tracked codes now. Download the labels below.",
    doneRows: "Rows that are done:",
    waitingRows: "Rows that are not done:",
    refusedRows: "Rows that were not accepted:",
    refusedHelp: "Check the links of these rows.",
    stop: {
      offline:
        "The connection stopped. Try again: the rows that are done keep their codes, and no code is made two times.",
      "signed-out": "You are signed out. Sign in again to make the other codes.",
      busy: "That was too fast for our server. Wait one minute, and try again: the rows that are done keep their codes.",
      server:
        "Something went wrong on our side. Try again: the rows that are done keep their codes, and no code is made two times.",
    },
    sameNames: {
      title: (value) =>
        value === 1
          ? "1 row has the name of a Tracked code in your account, but another link."
          : `${format.format(value)} rows have the names of Tracked codes in your account, but other links.`,
      inList: "In the list:",
      inAccount: "Your code opens:",
      newest: (value) => `You have ${value} codes with this name. This is the newest one.`,
      more: (value) => `And ${count(value, "more row")}.`,
      choices: {
        present: {
          label: "Use my present codes",
          help: "The labels that you printed stay correct. The codes open the links of your account, not the links of the list.",
        },
        new: {
          label: "Make new codes with the links of the list",
          help: "The labels that you printed still open the old links.",
        },
      },
      dashboard: "To change the link of a present code, open your QR codes",
      undecided: "Without your choice, these rows have no code, and they are not in the files.",
    },
    filesHaveOnly: (ready, waiting, undecided) =>
      [
        `The files have ${count(ready, "code")}.`,
        ...(waiting > 0
          ? [`${count(waiting, "row is", "rows are")} not in them, because the Tracked code is not made yet.`]
          : []),
        ...(undecided > 0
          ? [`${count(undecided, "row is", "rows are")} not in them, because step 2 needs your choice.`]
          : []),
      ].join(" "),
    filesNeedCodes: "Make the Tracked codes first. Then you can download them.",
    filesNeedChoice: "Step 2 needs your choice first. Then you can download the codes.",
    openCodes: "Open your QR codes",
    changeLater: "You can change each link there at any time.",
  },

  design: {
    title: "Color and logo",
    color: "Color of the codes",
    colorCode: "Color code",
    colorProblem: {
      "low-contrast": "This color is too light on white paper. Some phones will not read the codes.",
      inverted: "This color is too light on white paper. Some phones will not read the codes.",
      unreadable: "Phones cannot read codes in this color on white paper. Choose a darker color.",
    },
    logo: "Logo in the center",
    addLogo: "Add your logo",
    logoHelp: "PNG, JPG, or WebP, up to 5 MB",
    changeLogo: "Change",
    removeLogo: "Remove the logo",
    preparingLogo: "Preparing the logo…",
    logoProblem: {
      type: "Choose a PNG, JPG, or WebP picture.",
      size: "This picture is larger than 5 MB. Choose a smaller one.",
      unreadable: "This picture does not open. Choose another one.",
      "too-detailed": "This picture has too many details. Choose a simpler one.",
    },
  },

  sheet: {
    title: "Label sheet",
    paper: "Paper",
    a4: "A4",
    letter: "Letter",
    layout: "Labels on a page",
    plainGroup: "Normal paper, with lines to cut",
    stickerGroup: "Sticker sheets",
    layoutOption: ({ width, height, paper, isSticker }, value) => {
      const size =
        paper === "letter"
          ? `${toInches(width)} × ${toInches(height)} in`
          : `${toMillimeters(width, isSticker)} × ${toMillimeters(height, isSticker)} mm`;
      return `${count(value, "label")}, ${size}`;
    },
    copies: "Copies of each label",
    names: "Show the name on the label",
    preview: "The label sheet",
    previewExample: "Example. Your labels show here.",
    page: (page, value) => `Page ${page} of ${value}`,
    previousPage: "Previous page",
    nextPage: "Next page",
    tooSmall:
      "Some codes are very small on this label, and a phone can miss them. Choose larger labels, or Tracked codes: their links are short.",
    stickerHelp:
      "Compare the size and the number of labels with your sticker sheet. Its edges can be a little different, so print one page on normal paper first, and hold it against the sticker sheet.",
  },

  files: {
    title: "Download",
    sheet: "Label sheet (PDF)",
    sheetDetail: (labels, pages) => `${count(labels, "label")} on ${count(pages, "page")}`,
    zip: "All pictures (ZIP)",
    zipDetail: (value) => `${count(value, "file")} with your names, and a list`,
    format: "Pictures as",
    formats: { png: "PNG", svg: "SVG" },
    working: (done, total) => `Code ${done} of ${total}`,
    checking: "Checking your codes…",
    cancel: "Stop",
    empty: "Add your list first.",
    needAnswer: "Answer the question about your list first.",
    noCodes: "No row has a code yet. Check the rows of your list.",
    needColor: "Phones cannot read codes in this color. Choose a darker one in step 3.",
    sheetDone:
      "The download started. Print at “Actual size” or 100 %, and scan one code before you print all pages.",
    zipDone: "The download started. Scan one code before you print all of them.",
    stopped: {
      failed: "The file was not made. Try again. On a phone, fewer rows or a smaller logo can help.",
      canceled: "Stopped. No file was made.",
      offline:
        "No file was made, because the page could not load a part that it needs. Check your connection, and try again.",
      changed: "You changed the list or a setting, so the file was stopped. Download it again.",
      "not-checked":
        "We cannot check your Tracked codes now, so no file was made. Check your connection, and try again in one minute.",
    },
    lostRows: "No file was made. The Tracked codes of these rows were deleted or changed:",
    lostHelp: "See step 2, or download the files without them.",
    tooManyLabels: (max) =>
      `One file can have ${format.format(max)} labels. Use fewer copies, or print the file again.`,
    sheetName: "qr-code-labels",
    zipName: "qr-codes",
    headings: { file: "File", name: "Name", content: "Content", shortLink: "Short link" },
  },
};

/** The exact size only for a sticker, because the user compares it. */
function toMillimeters(value: number, isExact: boolean): string {
  return new Intl.NumberFormat("en", { maximumFractionDigits: isExact ? 1 : 0 }).format(value);
}

/** Label sizes have parts such as 2 5/8 inches. */
function toInches(value: number): string {
  return new Intl.NumberFormat("en", { maximumFractionDigits: 2 }).format(value / 25.4);
}
