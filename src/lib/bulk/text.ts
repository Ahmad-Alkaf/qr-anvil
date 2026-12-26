import type { ColorProblem } from "@/lib/ar/colors";
import type { LogoProblem } from "@/lib/logo-image";
import type { FileStop, ListHeadings } from "./code-files";
import type { StopCause } from "./editable-codes";
import type { ContentCount, RowProblem } from "./list";
import type { ListFileProblem } from "./list-file";
import type { NumberedList } from "./numbered-list";
import type { Sheet } from "./sheet";
import type { Separator } from "./table";

/** All text of the tool. Each page loads only its own language. */
export interface BulkText {
  isRtl: boolean;
  path: string;
  signInPath: string;
  codesPath: string;

  list: {
    label: string;
    help: string;
    placeholder: string;
    openFile: string;
    dropHere: string;
    numbered: string;
    example: string;
    exampleRows: string;
    clear: string;
    undo: string;
    replaced: string;
    /** The user signed out, and the list left the page. */
    removed: string;
    fileOpened: (name: string) => string;
    fileGuess: string;
    fileProblem: Record<ListFileProblem, string>;
  };

  numbered: {
    title: string;
    name: string;
    nameDefault: string;
    link: string;
    linkPlaceholder: string;
    linkHelp: string;
    from: string;
    to: string;
    wrongRange: string;
    add: (count: number) => string;
    /** The name and the link of the first row. */
    firstRow: string;
    defaults: Pick<NumberedList, "from" | "to">;
  };

  /** The question when the list has more than one meaning. */
  question: {
    link: string;
    text: string;
    example: (rows: number[]) => string;
    name: string;
    help: string;
  };

  report: {
    codes: (count: ContentCount) => string;
    wrongRows: (count: number) => string;
    wrongRowsHelp: string;
    row: (number: number) => string;
    goToRow: (number: number) => string;
    problem: Record<Exclude<RowProblem, "repeated">, string>;
    repeated: (firstRow: number) => string;
    acceptTexts: (count: number) => string;
    acceptHelp: string;
    joinedRows: (lines: number) => string;
    more: (count: number) => string;
    tooManyRows: (total: number, max: number) => string;
    sameName: string;
    addHttps: (count: number) => string;
    hasHeading: string;
    reading: string;
    separator: string;
    separators: Record<Separator, string>;
    nameColumn: string;
    contentColumn: string;
    noColumn: string;
    column: (number: number, example: string) => string;
  };

  rows: {
    title: string;
    noName: string;
    showAll: (count: number) => string;
    showLess: string;
    ready: string;
    waiting: string;
    refused: string;
    normal: string;
    text: string;
  };

  mode: {
    legend: string;
    normal: string;
    normalHelp: string;
    editable: string;
    editableHelp: string;
  };

  editable: {
    checking: string;
    signIn: string;
    signInHelp: string;
    loadFailed: string;
    tryAgain: string;
    possible: (possible: number, waiting: number) => string;
    limit: string;
    limitReached: string;
    alreadyReady: (count: number) => string;
    normalRows: (count: number) => string;
    noLinks: string;
    create: (count: number) => string;
    creating: (done: number, total: number) => string;
    allReady: string;
    doneRows: string;
    waitingRows: string;
    refusedRows: string;
    refusedHelp: string;
    stop: Record<StopCause, string>;
    filesHaveOnly: (ready: number, waiting: number) => string;
    filesNeedCodes: string;
    openCodes: string;
    changeLater: string;
  };

  design: {
    title: string;
    color: string;
    colorCode: string;
    colorProblem: Record<ColorProblem, string>;
    logo: string;
    addLogo: string;
    logoHelp: string;
    changeLogo: string;
    removeLogo: string;
    preparingLogo: string;
    logoProblem: Record<LogoProblem, string>;
  };

  sheet: {
    title: string;
    paper: string;
    a4: string;
    letter: string;
    layout: string;
    plainGroup: string;
    stickerGroup: string;
    layoutOption: (sheet: Sheet, count: number) => string;
    copies: string;
    names: string;
    preview: string;
    previewExample: string;
    page: (page: number, count: number) => string;
    previousPage: string;
    nextPage: string;
    tooSmall: string;
    stickerHelp: string;
  };

  files: {
    title: string;
    sheet: string;
    sheetDetail: (labels: number, pages: number) => string;
    zip: string;
    zipDetail: (count: number) => string;
    format: string;
    formats: Record<"png" | "svg", string>;
    working: (done: number, total: number) => string;
    checking: string;
    cancel: string;
    empty: string;
    needAnswer: string;
    noCodes: string;
    sheetDone: string;
    zipDone: string;
    stopped: Record<Exclude<FileStop["cause"], "lost">, string>;
    lostRows: string;
    lostHelp: string;
    tooManyLabels: (max: number) => string;
    sheetName: string;
    zipName: string;
    headings: ListHeadings;
  };
}
