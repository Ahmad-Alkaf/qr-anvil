import { describe, expect, it } from "vitest";
import { readList, type ListChoices, type ReadList } from "@/lib/bulk/list";

/**
 * Lists as people paste them. A list gives exactly these codes, or it gives a
 * question with these choices. The page must never make a code that is not the
 * one of the user without a sign.
 */
interface ListCase {
  /** What is special. */
  is: string;
  list: string;
  /** "name=content" of each code. With a question: after the first answer. */
  codes: string[];
  /** "row: problem" of each row without a code. */
  wrong?: string[];
  /** The contents of the choices, and the codes after the last answer. */
  asks?: string[];
  last?: string[];
  /** The first row that is the example of the question. */
  row?: number;
  choices?: ListChoices;
}

const rows = (...lines: string[]) => lines.join("\n");
const E = "https://example.com";
const MAP = "https://www.google.com/maps/@24.7136,46.6753,15z/data=!3m1!4b1?entry=ttu";
const WIFI = "WIFI:T:WPA;S:net1;P:pass1;;";
const CONTACT = "BEGIN:VCARD\nVERSION:3.0\nN:Ali;Sara;;;\nTEL;TYPE=CELL:+966501234567\nEND:VCARD";

const SURE: ListCase[] = [
  // One column.
  { is: "one link", list: `${E}/1`, codes: [`=${E}/1`] },
  { is: "links only", list: rows(`${E}/1`, `${E}/2`), codes: [`=${E}/1`, `=${E}/2`] },
  { is: "links without https://", list: rows("example.com/1", "www.example.com"), codes: [`=${E}/1`, "=https://www.example.com"] },
  { is: "links with a heading", list: rows("URL", `${E}/1`, `${E}/2`), codes: [`=${E}/1`, `=${E}/2`] },
  { is: "serial numbers", list: rows("SN-001", "SN-002", "00123"), codes: ["=SN-001", "=SN-002", "=00123"] },
  { is: "serial numbers with a slash", list: rows("SPT/12", "TP/13"), codes: ["=SPT/12", "=TP/13"] },
  { is: "serial numbers with a heading", list: rows("Serial number", "SN-001", "SN-002"), codes: ["=SN-001", "=SN-002"] },
  { is: "a list from a program, with quotes and commas", list: rows(`"${E}/1",`, `"${E}/2",`, `"${E}/3"`), codes: [`=${E}/1`, `=${E}/2`, `=${E}/3`] },
  { is: "a comma after each link", list: rows(`${E}/1,`, `${E}/2,`, `${E}/3`), codes: [`=${E}/1`, `=${E}/2`, `=${E}/3`] },
  { is: "a semicolon after each link", list: rows(`${E}/1;`, `${E}/2;`), codes: [`=${E}/1`, `=${E}/2`] },
  { is: "map links only", list: rows(MAP, "https://maps.google.com/?q=24.7136,46.6753"), codes: [`=${MAP}`, "=https://maps.google.com/?q=24.7136,46.6753"] },

  // A name and a link.
  { is: "tabs", list: rows(`Table 1\t${E}/1`, `Table 2\t${E}/2`), codes: [`Table 1=${E}/1`, `Table 2=${E}/2`] },
  { is: "commas", list: rows(`Table 1,${E}/1`, `Table 2,${E}/2`), codes: [`Table 1=${E}/1`, `Table 2=${E}/2`] },
  { is: "commas with a space", list: rows(`Table 1, ${E}/1`, `Table 2, ${E}/2`), codes: [`Table 1=${E}/1`, `Table 2=${E}/2`] },
  { is: "semicolons", list: rows(`Table 1;${E}/1`, `Table 2;${E}/2`), codes: [`Table 1=${E}/1`, `Table 2=${E}/2`] },
  { is: "Arabic commas", list: rows(`طاولة 1، ${E}/1`, `طاولة 2، ${E}/2`), codes: [`طاولة 1=${E}/1`, `طاولة 2=${E}/2`] },
  { is: "Arabic names with tabs and a heading", list: rows("الاسم\tالرابط", `طاولة 1\t${E}/1`), codes: [`طاولة 1=${E}/1`] },
  { is: "one row with an Arabic comma", list: rows(`طاولة 1, ${E}/1`, `طاولة 2, ${E}/2`, `طاولة 3، ${E}/3`), codes: [`طاولة 1=${E}/1`, `طاولة 2=${E}/2`, `طاولة 3=${E}/3`] },
  { is: "only a space or a dash", list: rows(`Table 1 ${E}/1`, `Table 2 - ${E}/2`, `Table 3: ${E}/3`), codes: [`Table 1=${E}/1`, `Table 2=${E}/2`, `Table 3=${E}/3`] },
  { is: "a CSV file with quotes", list: '"Name","Link"\n"Smith, ""Joe""","https://example.com/1"\n"B","https://example.com/2"', codes: [`Smith, "Joe"=${E}/1`, `B=${E}/2`] },
  { is: "a heading with other words", list: rows("Table,Page", `Window,${E}/1`, `Door,${E}/2`), codes: [`Window=${E}/1`, `Door=${E}/2`] },
  { is: "a heading above a wrong link", list: rows("Table,Page", `Window,${E}/1`, `Door,${E}/2`, "Bar,htps://example.com/3"), codes: [`Window=${E}/1`, `Door=${E}/2`], wrong: ["4: link-error"] },
  { is: "a name with a comma in half of the rows", list: rows(`Table 1,${E}/1`, `Table 2, garden,${E}/2`), codes: [`Table 1=${E}/1`], wrong: ["2: other-column"] },
  { is: "the link first, names with a space", list: rows(`${E}/1,Table 1`, `${E}/2,Table 2`), codes: [`Table 1=${E}/1`, `Table 2=${E}/2`] },
  { is: "the link first, with a heading", list: rows("Link,Name", `${E}/1,#1`, `${E}/2,S/M`, `${E}/3,12/3`), codes: [`#1=${E}/1`, `S/M=${E}/2`, `12/3=${E}/3`] },
  { is: "the link first, with tabs", list: rows(`${E}/1\t#1`, `${E}/2\tS/M`), codes: [`#1=${E}/1`, `S/M=${E}/2`] },
  { is: "an address without a page cannot have a comma", list: rows("Shop,https://example.com,Riyadh", "Bar,https://example.org,Jeddah"), codes: ["Shop=https://example.com", "Bar=https://example.org"] },

  // More columns.
  { is: "a date after the link (heading)", list: rows("Name,Link,Install date", `Printer 1,${E}/help/1,12/05/2026`, `Printer 2,${E}/help/2,13/05/2026`), codes: [`Printer 1=${E}/help/1`, `Printer 2=${E}/help/2`] },
  { is: "a date after the link", list: rows(`Printer 1,${E}/help/1,12/05/2026`, `Printer 2,${E}/help/2,13/05/2026`), codes: [`Printer 1=${E}/help/1`, `Printer 2=${E}/help/2`] },
  { is: "a date after the link (semicolons)", list: rows(`Printer 1;${E}/help/1;12/05/2026`, `Printer 2;${E}/help/2;13/05/2026`), codes: [`Printer 1=${E}/help/1`, `Printer 2=${E}/help/2`] },
  { is: "an email after the link (heading)", list: rows("Name,Profile,Email", `Omar Ali,${E}/in/omar,omar@example.com`, `Sara Ali,${E}/in/sara,sara@example.com`), codes: [`Omar Ali=${E}/in/omar`, `Sara Ali=${E}/in/sara`] },
  { is: "an email after the link", list: rows(`Omar,${E}/in/omar,omar@example.com`, `Sara,${E}/in/sara,sara@example.com`), codes: [`Omar=${E}/in/omar`, `Sara=${E}/in/sara`] },
  { is: "an email before the link", list: rows("Name,Email,Link", `Omar,omar@example.com,${E}/in/omar`), codes: [`Omar=${E}/in/omar`] },
  { is: "a file name after the link (heading)", list: rows("Product,Link,Picture", `Cup,${E}/cup,photo1.jpg`, `Box,${E}/box,photo2.jpg`), codes: [`Cup=${E}/cup`, `Box=${E}/box`] },
  { is: "a percent after the link", list: rows(`Cup,${E}/cup,5%`, `Box,${E}/box,10%`), codes: [`Cup=${E}/cup`, `Box=${E}/box`] },
  { is: "a price with its sign after the link", list: rows(`Cup,${E}/cup,$5.00`, `Box,${E}/box,$7.50`), codes: [`Cup=${E}/cup`, `Box=${E}/box`] },
  { is: "a price after the link (heading)", list: rows("Item;URL;Price", `Cup;${E}/cup;5,00`, `Box;${E}/box;7,50`), codes: [`Cup=${E}/cup`, `Box=${E}/box`] },
  { is: "a phone after the link (Arabic heading)", list: rows("الاسم,الرابط,الجوال", `سارة,${E}/s,0501234567`, `علي,${E}/a,0507654321`), codes: [`سارة=${E}/s`, `علي=${E}/a`] },
  { is: "a note with a space after the link", list: rows(`A,${E}/1,near the door`, `B,${E}/2,Lobby`, `C,${E}/3,first floor`), codes: [`A=${E}/1`, `B=${E}/2`, `C=${E}/3`] },
  { is: "a note in quotes after the link", list: rows(`A,${E}/1,"red,blue"`, `B,${E}/2,"green"`), codes: [`A=${E}/1`, `B=${E}/2`] },
  { is: "a note with a space in one row", list: rows(`A,${E}/1`, `B,${E}/2, near the door`, `C,${E}/3`), codes: [`A=${E}/1`, `B=${E}/2`, `C=${E}/3`] },
  { is: "an empty last column", list: rows("Name,Link,Note", `A,${E}/1,`, `B,${E}/2,here`), codes: [`A=${E}/1`, `B=${E}/2`] },
  { is: "a number before the name", list: rows("ID,Link,Name", `7,${E}/1,Lab`, `8,${E}/2,Office`), codes: [`Lab=${E}/1`, `Office=${E}/2`] },
  { is: "seven columns", list: rows("Device\tFloor\tDate\tPrice\tURL\tOwner\tNote", `Printer\t2\t2026-05-12\t5,00\t${E}/p\tSara\tred, blue`), codes: [`Printer=${E}/p`] },
  { is: "two columns with links, and one is the link (heading)", list: rows("Name,Link,Image", `Cup,${E}/cup,https://cdn.example.com/cup.jpg`), codes: [`Cup=${E}/cup`] },

  // The separator is in the link or in the content.
  { is: "links in quotes", list: rows(`A,"${E}/cart?ids=11,12"`, `B,"${E}/cart?ids=21,22"`), codes: [`A=${E}/cart?ids=11,12`, `B=${E}/cart?ids=21,22`] },
  { is: "links with commas in a list with tabs", list: rows(`A\t${E}/cart?ids=11,12`, `B\t${E}/a,b.html`), codes: [`A=${E}/cart?ids=11,12`, `B=${E}/a,b.html`] },
  { is: "links with a comma in each row, below two titles", list: rows("Name,Link", `A,${E}/cart?ids=11,12`, `B,${E}/cart?ids=21,22`), codes: [`A=${E}/cart?ids=11,12`, `B=${E}/cart?ids=21,22`] },
  { is: "links with semicolons in a list with commas", list: rows(`A,${E}/a;b=1`, `B,${E}/c`), codes: [`A=${E}/a;b=1`, `B=${E}/c`] },
  { is: "map links", list: rows(`Riyadh,${MAP}`, "Office,https://maps.google.com/?q=24.7136,46.6753", "Bar,https://waze.com/ul?ll=24.7,46.6&navigate=yes"), codes: [`Riyadh=${MAP}`, "Office=https://maps.google.com/?q=24.7136,46.6753", "Bar=https://waze.com/ul?ll=24.7,46.6&navigate=yes"] },
  { is: "a map link with an address, and a date", list: "Office,https://www.google.com/maps/place/King+Fahd+Rd,+Riyadh/@24.7136,46.6753,17z,12/05/2026", codes: ["Office=https://www.google.com/maps/place/King+Fahd+Rd,+Riyadh/@24.7136,46.6753,17z"] },
  { is: "Wi-Fi codes in a list with commas", list: rows(`Room 1,${WIFI}`, "Room 2,WIFI:T:WPA;S:net2;P:a,b;;"), codes: [`Room 1=${WIFI}`, "Room 2=WIFI:T:WPA;S:net2;P:a,b;;"] },
  { is: "Wi-Fi codes in a list with semicolons", list: rows(`Room 1;${WIFI};Floor 1`, `Room 2;${WIFI};Floor 2`), codes: [`Room 1=${WIFI}`, `Room 2=${WIFI}`] },
  { is: "Wi-Fi codes only", list: rows(WIFI, "WIFI:T:WPA;S:net2;P:pass2;;"), codes: [`=${WIFI}`, "=WIFI:T:WPA;S:net2;P:pass2;;"] },
  { is: "a contact with more than one line", list: `Sara,${CONTACT}\nOffice,tel:+966501234567`, codes: [`Sara=${CONTACT}`, "Office=tel:+966501234567"] },
  { is: "places, calls, and emails", list: rows("Office,geo:24.7136,46.6753", "Desk,tel:+966112345678;ext=12", "Help,mailto:help@example.com?subject=Room"), codes: ["Office=geo:24.7136,46.6753", "Desk=tel:+966112345678;ext=12", "Help=mailto:help@example.com?subject=Room"] },
  { is: "a call with a floor after it", list: rows("Office,tel:+966501234567,Floor 2", "Desk,tel:+966501234568,Lobby"), codes: ["Office=tel:+966501234567", "Desk=tel:+966501234568"] },
  { is: "a phone code in a list of links", list: rows(`A,${E}/1`, `B,${E}/2`, "C,tel:+966501234567"), codes: [`A=${E}/1`, `B=${E}/2`, "C=tel:+966501234567"] },

  // Texts.
  { is: "a name and a text", list: rows("Printer,SN-001", "Scanner,SN-002"), codes: ["Printer=SN-001", "Scanner=SN-002"] },
  { is: "a text with an Arabic comma in a CSV file", list: rows("Name,Content", "طابعة 1,رقم 23، الدور 3", "طابعة 2,رقم 24، الدور 1"), codes: ["طابعة 1=رقم 23، الدور 3", "طابعة 2=رقم 24، الدور 1"] },
  { is: "a row without its text", list: rows("Printer,SN-001", "Scanner,SN-002", "Kitchen"), codes: ["Printer=SN-001", "Scanner=SN-002"], wrong: ["3: no-content"] },
  { is: "the serial number first (heading)", list: rows("Serial number\tDevice\tFloor", "SN-1\tPrinter\t2"), codes: ["Printer=SN-1"] },

  // Rows that need a look of the user.
  { is: "a comma in a name, and a wrong link", list: rows(`Table 7,${E}/7`, `Table 8,${E}/8`, `Table 9, garden,${E}/9`, "Table 10,htps://example.com/10", `Table 11,${E}/11`), codes: [`Table 7=${E}/7`, `Table 8=${E}/8`, `Table 11=${E}/11`], wrong: ["3: other-column", "4: link-error"] },
  { is: "a text in a list of links", list: rows(`A,${E}/1`, `B,${E}/2`, "C,SN-00123"), codes: [`A=${E}/1`, `B=${E}/2`], wrong: ["3: text"] },
  { is: "wrong links only", list: rows("A,htps://example.com/1", "B,http//example.com/2", "C,https;//example.com/3"), codes: [], wrong: ["1: link-error", "2: link-error", "3: link-error"] },
  { is: "a link in brackets", list: rows(`Table 1 (${E}/1)`, `Table 2 (${E}/2)`), codes: [], wrong: ["1: link-in-text", "2: link-in-text"] },
  { is: "a text with a comma next to links", list: rows(`A,${E}/1`, "B,Keep dry, do not open"), codes: [`A=${E}/1`], wrong: ["2: more-cells"] },
  { is: "a comma in a name and in a text next to Wi-Fi codes", list: rows(`Room 1,${WIFI},Lobby`, `Room 2, left,${WIFI},`, "Room 3,Keep dry, not open,", `Room 4,${WIFI},Bar`), codes: [`Room 1=${WIFI}`, `Room 4=${WIFI}`], wrong: ["2: other-column", "3: more-cells"] },
  { is: "texts below the title of a link", list: rows("Name,Link", "Cup,SN-1", "Box,SN-2"), codes: [], wrong: ["2: text", "3: text"] },
  { is: "a text with a comma, and a column after it", list: rows("Name,Text,Floor", "Cup,Keep dry, do not open,2", "Box,Fragile,3"), codes: ["Box=Fragile"], wrong: ["2: more-cells"] },
  { is: "a space in a link", list: rows(`A,${E}/my page`, `B,${E}/2`), codes: [`B=${E}/2`], wrong: ["1: space-in-link"] },
];

const ASKS: ListCase[] = [
  { is: "a comma in each link, without a heading", list: rows(`A,${E}/cart?ids=11,12`, `B,${E}/cart?ids=21,22`, `C,${E}/cart?ids=31,32`), row: 1, asks: [`${E}/cart?ids=11`, `${E}/cart?ids=11,12`], codes: [`A=${E}/cart?ids=11`, `B=${E}/cart?ids=21`, `C=${E}/cart?ids=31`], last: [`A=${E}/cart?ids=11,12`, `B=${E}/cart?ids=21,22`, `C=${E}/cart?ids=31,32`] },
  { is: "a comma in one link", list: rows(`Red,${E}/red`, `Both,${E}/red,blue`, `Blue,${E}/blue`), row: 2, asks: [`${E}/red`, `${E}/red,blue`], codes: [`Red=${E}/red`, `Both=${E}/red`, `Blue=${E}/blue`], last: [`Red=${E}/red`, `Both=${E}/red,blue`, `Blue=${E}/blue`] },
  { is: "a comma in one link below two titles", list: rows("Name,Link", `Red,${E}/red`, `Both,${E}/red,blue`), row: 3, asks: [`${E}/red`, `${E}/red,blue`], codes: [`Red=${E}/red`, `Both=${E}/red`], last: [`Red=${E}/red`, `Both=${E}/red,blue`] },
  { is: "a comma in one link of links only", list: rows(`${E}/a,b`, `${E}/c`, `${E}/d`), row: 1, asks: [`${E}/a`, `${E}/a,b`], codes: [`b=${E}/a`, `=${E}/c`, `=${E}/d`], last: [`=${E}/a,b`, `=${E}/c`, `=${E}/d`] },
  { is: "a page with a comma", list: `Page,${E}/a,b.html`, row: 1, asks: [`${E}/a`, `${E}/a,b.html`], codes: [`Page=${E}/a`], last: [`Page=${E}/a,b.html`] },
  { is: "the link first, names without a space", list: rows(`${E}/1,#1`, `${E}/2,S/M`, `${E}/3,12/3`), row: 1, asks: [`${E}/1`, `${E}/1,#1`], codes: [`#1=${E}/1`, `S/M=${E}/2`, `12/3=${E}/3`], last: [`=${E}/1,#1`, `=${E}/2,S/M`, `=${E}/3,12/3`] },
  { is: "the link first, a comma in one link", list: rows(`${E}/red,Red`, `${E}/red,blue,Both`, `${E}/blue,Blue`), row: 2, asks: [`${E}/red`, `${E}/red,blue`, `${E}/red,blue,Both`], codes: [`Red=${E}/red`, `blue=${E}/red`, `Blue=${E}/blue`], last: [`=${E}/red,Red`, `=${E}/red,blue,Both`, `=${E}/blue,Blue`] },
  { is: "a file name after the link", list: rows(`Cup,${E}/cup,photo1.jpg`, `Box,${E}/box,photo2.jpg`), row: 1, asks: [`${E}/cup`, `${E}/cup,photo1.jpg`], codes: [`Cup=${E}/cup`, `Box=${E}/box`], last: [`Cup=${E}/cup,photo1.jpg`, `Box=${E}/box,photo2.jpg`] },
  { is: "a price after the link", list: rows(`Cup;${E}/cup;5.00`, `Box;${E}/box;7.50`), row: 1, asks: [`${E}/cup`, `${E}/cup;5.00`], codes: [`Cup=${E}/cup`, `Box=${E}/box`], last: [`Cup=${E}/cup;5.00`, `Box=${E}/box;7.50`] },
  { is: "a word after the link (Arabic)", list: rows(`طاولة 1,${E}/1,الصالة`, `طاولة 2,${E}/2,الحديقة`), row: 1, asks: [`${E}/1`, `${E}/1,الصالة`], codes: [`طاولة 1=${E}/1`, `طاولة 2=${E}/2`], last: [`طاولة 1=${E}/1,%D8%A7%D9%84%D8%B5%D8%A7%D9%84%D8%A9`, `طاولة 2=${E}/2,%D8%A7%D9%84%D8%AD%D8%AF%D9%8A%D9%82%D8%A9`] },
  { is: "a note with a space in one of two rows", list: rows(`A,${E}/1,near the door`, `B,${E}/2,Lobby`), row: 2, asks: [`${E}/2`, `${E}/2,Lobby`], codes: [`A=${E}/1`, `B=${E}/2`], last: [`A=${E}/1`, `B=${E}/2,Lobby`] },
  { is: "an Arabic comma after the link", list: rows(`طاولة 1، ${E}/1، الصالة`, `طاولة 2، ${E}/2,3، الحديقة`), codes: [`طاولة 1=${E}/1`, `طاولة 2=${E}/2,3`] },
  { is: "a decimal comma below three titles", list: rows("Item,Link,Price", `Cup,${E}/cup,5,00`, `Box,${E}/box,7,50`), row: 2, asks: [`${E}/cup`, `${E}/cup,5`], codes: [`Cup=${E}/cup`, `Box=${E}/box`], last: [`Cup=${E}/cup,5`, `Box=${E}/box,7`] },
  { is: "a jsessionid in a list with semicolons", list: rows(`A;${E}/a;jsessionid=1F`, `B;${E}/b`), row: 1, asks: [`${E}/a`, `${E}/a;jsessionid=1F`], codes: [`A=${E}/a`, `B=${E}/b`], last: [`A=${E}/a;jsessionid=1F`, `B=${E}/b`] },
  { is: "a name, a colon, and a comma after the link", list: rows(`Table 1: ${E}/1,garden`, `Table 2: ${E}/2,hall`), row: 1, asks: [`${E}/1`, `${E}/1,garden`], codes: [`Table 1=${E}/1`, `Table 2=${E}/2`], last: [`Table 1=${E}/1,garden`, `Table 2=${E}/2,hall`] },
  { is: "a comma and a semicolon after the link", list: `${E}/a;b,Table 1`, row: 1, asks: [`${E}/a`, `${E}/a;b`], codes: [`b,Table 1=${E}/a`], last: [`Table 1=${E}/a;b`] },
  { is: "two columns with links", list: rows(`Cup,${E}/cup,https://cdn.example.com/cup.jpg`, `Box,${E}/box,https://cdn.example.com/box.jpg`), row: 1, asks: [`${E}/cup`, "https://cdn.example.com/cup.jpg"], codes: [`Cup=${E}/cup`, `Box=${E}/box`], last: ["Cup=https://cdn.example.com/cup.jpg", "Box=https://cdn.example.com/box.jpg"] },
  { is: "two titles for a link", list: rows("Name\tWebsite\tMenu link", `Bar\t${E}\t${E}/menu`), row: 2, asks: [E, `${E}/menu`], codes: [`Bar=${E}`], last: [`Bar=${E}/menu`] },
  { is: "an email with commas in its text", list: rows("Help,mailto:help@example.com?subject=Hello, room 5", "Shop,mailto:shop@example.com"), row: 1, asks: ["mailto:help@example.com?subject=Hello", "mailto:help@example.com?subject=Hello, room 5"], codes: ["Help=mailto:help@example.com?subject=Hello", "Shop=mailto:shop@example.com"], last: ["Help=mailto:help@example.com?subject=Hello, room 5", "Shop=mailto:shop@example.com"] },
  { is: "three columns with texts", list: rows("Printer\tSN-001\tFloor 2", "Scanner\tSN-002\tFloor 3"), row: 1, asks: ["Printer", "SN-001", "Floor 2"], codes: ["SN-001=Printer", "SN-002=Scanner"], last: ["Printer=Floor 2", "Scanner=Floor 3"] },
  { is: "texts with a comma in some rows", list: rows("Ahmad, Sara", "Omar"), row: 1, asks: ["Ahmad, Sara", "Sara"], codes: ["=Ahmad, Sara", "=Omar"], last: ["Ahmad=Sara"], },
  { is: "a text with a comma below two titles", list: rows("Name,Content", "Box,Keep dry, do not open", "Cup,Fragile"), row: 2, asks: ["Keep dry", "Keep dry, do not open"], codes: ["Box=Keep dry", "Cup=Fragile"], last: ["Box=Keep dry, do not open", "Cup=Fragile"] },
];

const show = ({ rows: codes }: ReadList) => codes.map(({ name, content }) => `${name}=${content}`);
const showWrong = ({ wrongRows }: ReadList) => wrongRows.map(({ number, problem }) => `${number}: ${problem}`);

describe("lists with one meaning", () => {
  it.each([...SURE, ...ASKS.filter(({ asks }) => !asks)])("$is", ({ list, codes, wrong = [], choices }) => {
    // The same list from a Windows file.
    for (const text of [list, `\ufeff${list}\n`]) {
      const read = readList(text, choices);
      expect(read.question?.options).toBeUndefined();
      expect(show(read)).toEqual(codes);
      expect(showWrong(read)).toEqual(wrong);
    }
  });
});

describe("lists with a question", () => {
  it.each(ASKS.filter(({ asks }) => asks))("$is", ({ list, codes, last, asks, row }) => {
    const { question } = readList(list);
    expect(question?.options.map(({ examples }) => examples[0].content)).toEqual(asks);
    expect(question?.rows.map(({ number }) => number)).toEqual([row]);
    expect(question?.answer).toBe(-1);
    const answers = question!.options.map(({ reading }) => readList(list, { answer: reading }));
    expect(answers.map((read) => read.question?.answer)).toEqual(answers.map((_, index) => index));
    expect(show(answers[0])).toEqual(codes);
    expect(show(answers.at(-1)!)).toEqual(last);
  });

  it("shows two rows when one row does not separate the choices", () => {
    const list = rows(`${E}/red,blue1,Table 1`, `${E}/red,blue2,Table 2`, `${E}/red,blue3,Table 3, garden`);
    const { question } = readList(list);
    expect(question?.rows).toEqual([
      { number: 1, text: `${E}/red,blue1,Table 1` },
      { number: 3, text: `${E}/red,blue3,Table 3, garden` },
    ]);
    const shown = question!.options.map(({ examples }) => examples.map(({ content }) => content));
    expect(shown).toEqual([
      [`${E}/red`, `${E}/red`],
      [`${E}/red`, `${E}/red,blue3`],
      [`${E}/red,blue1`, `${E}/red,blue3`],
    ]);
  });
});

describe("lists of all kinds, without quotes", () => {
  const links = {
    plain: (i: number) => `${E}/menu?table=${i}`,
    comma: (i: number) => `${E}/red,blue${i}`,
    numbers: (i: number) => `${E}/cart?ids=${i}1,${i}2`,
    semicolon: (i: number) => `${E}/a;jsessionid=${i}F`,
    map: (i: number) => `https://www.google.com/maps/@24.71${i},46.67${i},15z`,
    domain: (i: number) => `https://shop${i}.example.com`,
    network: (i: number) => `WIFI:T:WPA;S:net${i};P:a,b${i};;`,
    mixed: (i: number) => (i === 2 ? `${E}/red,blue` : `${E}/${i}`),
    wrong: (i: number) => (i === 2 ? `htps://example.com/${i}` : `${E}/${i}`),
    text: (i: number) => (i === 2 ? "one text, more text; end، yes" : `${E}/${i}`),
  };
  const others = {
    date: (i: number) => `1${i}/05/2026`,
    price: (i: number) => `${i}.50`,
    word: (i: number) => ["Lobby", "Bar", "Hall", "Roof"][i % 4],
    words: (i: number) => `Floor ${i}`,
    some: (i: number) => (i % 2 ? "Lobby" : ""),
    file: (i: number) => `photo${i}.jpg`,
  };
  const names = {
    usual: (i: number) => `Table ${i}`,
    short: (i: number) => `#${i}`,
    odd: (i: number) => (i === 3 ? "Table 3, garden; left، end" : `Table ${i}`),
  };
  const layouts = ["name link", "link name", "name link other", "other name link", "link"];
  const titles: Record<string, string> = { name: "Name", link: "Link", other: "Note" };

  it.each([",", ", ", ";", "،", "\t"])("never give a wrong code without a sign (%j)", (mark) => {
    for (const layout of layouts) {
      for (const getLink of Object.values(links)) {
        for (const getName of Object.values(names)) {
          for (const getOther of Object.values(others)) {
            for (const hasHeading of [false, true]) {
              const columns = layout.split(" ");
              const lines = [1, 2, 3, 4].map((i) =>
                columns
                  .map((column) => (column === "link" ? getLink(i) : column === "name" ? getName(i) : getOther(i)))
                  .join(mark),
              );
              if (hasHeading) lines.unshift(columns.map((column) => titles[column]).join(mark));
              const list = lines.join("\n");
              /** Each row has its code, or the page tells that it has none. */
              const isCorrect = (read: ReadList) =>
                [1, 2, 3, 4].every((i) => {
                  const number = i + Number(hasHeading);
                  const row = read.rows.find((item) => item.number === number);
                  return row ? row.content === getLink(i) : read.wrongRows.some((item) => item.number === number);
                });
              const read = readList(list);
              const answers = read.question?.options.map(({ reading }) => readList(list, { answer: reading }));
              if (!(answers ?? [read]).some(isCorrect)) expect.fail(list);
              // The user must see the difference between the choices.
              const shown = read.question?.options.map(({ examples }) => examples.map(({ content }) => content).join("\n")) ?? [];
              if (new Set(shown).size < shown.length) expect.fail(`${list}\n${shown.join("\n")}`);
            }
          }
        }
      }
    }
  });
});
