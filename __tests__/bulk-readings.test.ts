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
  /** True when the page shows the choice for the heading, not selected. */
  hasBox?: boolean;
  /** The headings of the choices. */
  heads?: string[];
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
  { is: "a line between the name and the link", list: rows(`Table 1 | ${E}/1`, `Table 2 | ${E}/2`), codes: [`Table 1=${E}/1`, `Table 2=${E}/2`] },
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
  { is: "a column of pictures (heading)", list: rows("Name,Link,Image", `Cup,${E}/cup,https://cdn.example.com/cup.jpg`), codes: [`Cup=${E}/cup`] },
  { is: "a column of pictures before the link (heading)", list: rows("Product\tProduct photo\tShop page", `Cup\thttps://cdn.example.com/cup.jpg\t${E}/cup`), codes: [`Cup=${E}/cup`] },
  { is: "a column of logos (Arabic heading)", list: rows("الاسم\tالشعار\tصورة\tالصفحة", `مقهى\thttps://cdn.example.com/1.png\thttps://cdn.example.com/2.png\t${E}/1`), codes: [`مقهى=${E}/1`] },
  { is: "one column with links that has the heading of a picture", list: rows("Name\tFloor\tPhoto", `Cup\t2\t${E}/cup.jpg`), codes: [`Cup=${E}/cup.jpg`] },
  { is: "a date of a computer after the link", list: rows(`Printer 1,${E}/help/1,2026-05-12`, `Printer 2,${E}/help/2,2026-05-13`), codes: [`Printer 1=${E}/help/1`, `Printer 2=${E}/help/2`] },
  { is: "a date with the year first after the link", list: rows(`Printer 1;${E}/help/1;2026/05/12`, `Printer 2;${E}/help/2;2026/5/3`), codes: [`Printer 1=${E}/help/1`, `Printer 2=${E}/help/2`] },
  { is: "a date with Arabic digits after the link", list: rows(`طابعة 1,${E}/1,١٢/٠٥/٢٠٢٦`, `طابعة 2,${E}/2,٢٠٢٦-٠٥-١٣`), codes: [`طابعة 1=${E}/1`, `طابعة 2=${E}/2`] },

  // The column of the name.
  { is: "a name before a room", list: rows("Device name\tRoom\tHelp page\tInstall date\tOwner email", `Printer 1\t1.01\t${E}/1\t2026-05-12\tsara@example.com`), codes: [`Printer 1=${E}/1`] },
  { is: "a name after a room", list: rows("Room\tDevice name\tLink", `1.01\tPrinter 1\t${E}/1`), codes: [`Printer 1=${E}/1`] },
  { is: "a name before a location", list: rows("Asset name,Location,Link", `Pump 1,Hall A,${E}/1`), codes: [`Pump 1=${E}/1`] },
  { is: "a name before a room (Arabic)", list: rows("اسم الجهاز\tالغرفة\tالرابط", `طابعة 1\tغرفة 101\t${E}/1`), codes: [`طابعة 1=${E}/1`] },
  { is: "the first column when no heading tells the name", list: rows("Asset\tLocation\tLink", `Pump 1\tHall A\t${E}/1`), codes: [`Pump 1=${E}/1`] },
  { is: "a room after its floor", list: rows("Floor\tRoom\tLink", `1\tKitchen\t${E}/1`), codes: [`Kitchen=${E}/1`] },
  { is: "a product after its number", list: rows("SKU\tProduct\tLink", `SK-1\tChair\t${E}/1`), codes: [`Chair=${E}/1`] },
  { is: "names that are not the name of the row", list: rows("Employee,Username,E-mail name,File name,Link", `Sara Ali,sara1,sara2,sara.pdf,${E}/1`), codes: [`Sara Ali=${E}/1`] },
  { is: "names that are not the name of the row (Arabic)", list: rows("الموظف\tاسم المستخدم\tالرابط", `سارة\tsara1\t${E}/1`), codes: [`سارة=${E}/1`] },
  { is: "a price after the name", list: rows("Product\tPrice\tLink", `Cola\t1.50\t${E}/1`), codes: [`Cola=${E}/1`] },
  { is: "a site that is a link (Arabic heading)", list: rows("الموقع\tالفرع", `${E}/1\tالرياض`, `${E}/2\tجدة`), codes: [`الرياض=${E}/1`, `جدة=${E}/2`] },
  { is: "a site that is a place (Arabic heading)", list: rows("الموقع\tالرابط", `الرياض\t${E}/1`), codes: [`الرياض=${E}/1`] },
  { is: "a column of short addresses before the names", list: rows("shop1.example.com\tShop 1\thttps://dir.example.com/1", "shop2.example.com\tShop 2\thttps://dir.example.com/2"), codes: ["Shop 1=https://dir.example.com/1", "Shop 2=https://dir.example.com/2"] },
  { is: "short addresses as the only names", list: rows(`booking.com\t${E}/1`, `example.org\t${E}/2`), codes: [`booking.com=${E}/1`, `example.org=${E}/2`] },

  { is: "names with a link in them", list: rows(`Go ${E}/x\t${E}/a`, `Go ${E}/y\t${E}/b`), codes: [`=${E}/a`, `=${E}/b`] },
  { is: "merged cells before the names", list: rows(`Hall\tTable 1\t${E}/1`, `\tTable 2\t${E}/2`, `\tTable 3\t${E}/3`, `Roof\tTable 4\t${E}/4`), codes: [`Table 1=${E}/1`, `Table 2=${E}/2`, `Table 3=${E}/3`, `Table 4=${E}/4`] },
  // The separator is in the link or in the content.
  { is: "links in quotes", list: rows(`A,"${E}/cart?ids=11,12"`, `B,"${E}/cart?ids=21,22"`), codes: [`A=${E}/cart?ids=11,12`, `B=${E}/cart?ids=21,22`] },
  { is: "links with commas in a list with tabs", list: rows(`A\t${E}/cart?ids=11,12`, `B\t${E}/a,b.html`), codes: [`A=${E}/cart?ids=11,12`, `B=${E}/a,b.html`] },
  { is: "links in quotes, and a cell after them", list: rows(`A,"${E}/a",x=1`, `B,"${E}/b",x=2`), codes: [`A=${E}/a`, `B=${E}/b`] },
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

  // Quotes that a phone or a text program types.
  { is: "curly quotes", list: rows(`“Table 7, near the window”, ${E}/7`, `„Table 8, left“, ${E}/8`, `Table 9, ${E}/9`), codes: [`Table 7, near the window=${E}/7`, `Table 8, left=${E}/8`, `Table 9=${E}/9`] },
  { is: "Arabic quotes", list: rows(`«طاولة 7، قرب النافذة»، ${E}/7`, `”طاولة 8، يسار“، ${E}/8`), codes: [`طاولة 7، قرب النافذة=${E}/7`, `طاولة 8، يسار=${E}/8`] },
  { is: "curly quotes in a name", list: rows(`“Big” table, ${E}/1`, `مطعم «الريف», ${E}/2`, `Screen 65”, ${E}/3`), codes: [`“Big” table=${E}/1`, `مطعم «الريف»=${E}/2`, `Screen 65”=${E}/3`] },
  { is: "a curly quote without its end", list: rows(`“Table 1, ${E}/1`, `Table 2, ${E}/2”`, `Table 3, ${E}/3`), codes: [`“Table 1=${E}/1`, `Table 3=${E}/3`], wrong: ["2: not-a-link"] },

  // Texts.
  { is: "a name and a text", list: rows("Printer,SN-001", "Scanner,SN-002"), codes: ["Printer=SN-001", "Scanner=SN-002"] },
  { is: "a text with an Arabic comma in a CSV file", list: rows("Name,Content", "طابعة 1,رقم 23، الدور 3", "طابعة 2,رقم 24، الدور 1"), codes: ["طابعة 1=رقم 23، الدور 3", "طابعة 2=رقم 24، الدور 1"] },
  { is: "the ID first", list: rows("Asset ID\tAsset name", "A-1001\tPrinter", "A-1002\tScanner"), codes: ["Printer=A-1001", "Scanner=A-1002"] },
  { is: "the ID after the name", list: rows("Asset name\tAsset ID", "Printer\tA-1001", "Scanner\tA-1002"), codes: ["Printer=A-1001", "Scanner=A-1002"] },
  { is: "the number of a person first", list: rows("Employee ID,Employee name", "1001,Sara Ali", "1002,Omar Saleh"), codes: ["Sara Ali=1001", "Omar Saleh=1002"] },
  { is: "the number of a product first", list: rows("SKU,Product", "6281001,Cola", "6281002,Water"), codes: ["Cola=6281001", "Water=6281002"] },
  { is: "the number of a person first (Arabic)", list: rows("رقم الموظف\tاسم الموظف", "1001\tسارة", "1002\tعمر"), codes: ["سارة=1001", "عمر=1002"] },
  { is: "the number of a product first (Arabic)", list: rows("الباركود\tالمنتج", "6281001\tكولا", "6281002\tماء"), codes: ["كولا=6281001", "ماء=6281002"] },
  { is: "the tag first", list: rows("Asset tag\tDescription", "A-1\tPrinter", "A-2\tScreen"), codes: ["Printer=A-1", "Screen=A-2"] },
  { is: "the code of a product first (Arabic)", list: rows("كود المنتج\tالصنف", "A1\tكوب", "A2\tصندوق"), codes: ["كوب=A1", "صندوق=A2"] },
  { is: "a first name and a last name", list: rows("First name\tLast name", "Sara\tAli", "Omar\tSaleh"), codes: ["Sara=Ali", "Omar=Saleh"] },
  { is: "two numbers of a product", list: rows("SKU\tBarcode", "A1\t6281001", "A2\t6281002"), codes: ["A1=6281001", "A2=6281002"] },
  { is: "a heading above numbers only", list: rows("Barcode", "6281001", "6281002"), codes: ["=6281001", "=6281002"] },
  { is: "a heading above email addresses only", list: rows("Email", "sara@example.com", "omar@example.com"), codes: ["=sara@example.com", "=omar@example.com"] },

  // Each other word keeps the sequence: the name, and then the text.
  { is: "guests and their tables", list: rows("Guest\tTable", "Sara Ali\t5", "Omar Saleh\t7"), codes: ["Sara Ali=5", "Omar Saleh=7"] },
  { is: "guests and their tables (Arabic)", list: rows("الضيف\tالطاولة", "سارة\t٥", "عمر\t٧"), codes: ["سارة=٥", "عمر=٧"] },
  { is: "employees and their devices", list: rows("Employee,Device", "Sara Ali,Laptop 14", "Omar Saleh,Laptop 15"), codes: ["Sara Ali=Laptop 14", "Omar Saleh=Laptop 15"] },
  { is: "a phone that one person does not have", list: rows("Name\tPhone", "Sara\t0501234567", "Omar\t", "Mia\t0507654321"), codes: ["Sara=0501234567", "Mia=0507654321"], wrong: ["3: no-content"] },
  { is: "employees and their email addresses", list: rows("Employee\tWork email", "Sara\tsara@example.com", "Omar\tomar@example.com"), codes: ["Sara=sara@example.com", "Omar=omar@example.com"] },
  { is: "the number of the row before a text", list: rows("No.\tQuestion", "1\tWhat is a plant?", "2\tWhat is a star?"), codes: ["1=What is a plant?", "2=What is a star?"] },
  { is: "names and messages", list: rows("Name\tMessage", "Sara\tWelcome", "Omar\tThank you"), codes: ["Sara=Welcome", "Omar=Thank you"] },
  { is: "customers and their addresses", list: rows("Customer\tAddress", "Sara\tKing Street", "Omar\tMain Road"), codes: ["Sara=King Street", "Omar=Main Road"] },
  { is: "products with a usual word", list: rows("Product\tPrice", "Table\t50", "Chair\t20"), codes: ["Table=50", "Chair=20"] },

  // One usual word proves nothing: the first row stays, and the user has the choice.
  { is: "employees and their rooms, without a number", list: rows("Equipment\tRoom", "Pump A\tNorth", "Pump B\tSouth"), hasBox: true, codes: ["Equipment=Room", "Pump A=North", "Pump B=South"] },
  { is: "customers and their addresses (Arabic)", list: rows("العميل\tالعنوان", "سارة\tحي النخيل", "عمر\tحي العليا"), hasBox: true, codes: ["العميل=العنوان", "سارة=حي النخيل", "عمر=حي العليا"] },
  { is: "furniture", list: rows("Table,Oak wood", "Chair,Pine wood", "Lamp,Steel"), hasBox: true, codes: ["Table=Oak wood", "Chair=Pine wood", "Lamp=Steel"] },
  { is: "furniture, and one number", list: rows("Table,Oak wood", "Chair,5 legs", "Lamp,Steel"), hasBox: true, codes: ["Table=Oak wood", "Chair=5 legs", "Lamp=Steel"] },
  { is: "rooms with one note", list: rows("Room\tClean", "Hall\t", "Bar\t", "Roof\t2 days"), hasBox: true, codes: ["Room=Clean", "Roof=2 days"], wrong: ["2: no-content", "3: no-content"] },
  { is: "furniture only", list: rows("Table", "Chair", "Lamp"), hasBox: true, codes: ["=Table", "=Chair", "=Lamp"] },
  { is: "words of two languages", list: rows("Tisch\tTable", "Stuhl\tChair"), hasBox: true, codes: ["Tisch=Table", "Stuhl=Chair"] },
  { is: "sentences with a comma", list: rows("My name is Sara, I am new here", "Good morning, how is your day"), hasBox: true, codes: ["My name is Sara=I am new here", "Good morning=how is your day"] },
  { is: "one person without an email address", list: rows("Sara\tSales", "Omar\tomar@example.com", "Mia\tmia@example.com"), hasBox: true, codes: ["Sara=Sales", "Omar=omar@example.com", "Mia=mia@example.com"] },
  { is: "a woman with the name أسماء", list: rows("أسماء محمد\tمعلمة", "سارة علي\tطبيبة"), codes: ["أسماء محمد=معلمة", "سارة علي=طبيبة"] },
  { is: "a woman with the name أسماء in the second column", list: rows("معلمة\tأسماء محمد", "طبيبة\tسارة علي"), codes: ["معلمة=أسماء محمد", "طبيبة=سارة علي"] },
  { is: "a woman with the name أسماء, and numbers", list: rows("أسماء محمد\tمعلمة", "سارة علي\t1002", "هدى صالح\t1003"), hasBox: true, codes: ["أسماء محمد=معلمة", "سارة علي=1002", "هدى صالح=1003"] },
  { is: "the names of students (Arabic)", list: rows("أسماء الطلاب\tالدرجة", "سارة\t90", "عمر\t85"), codes: ["سارة=90", "عمر=85"] },
  { is: "a question above links", list: rows("Any questions?\tCall us", `Table 1\t${E}/1`, `Table 2\t${E}/2`), codes: [`Table 1=${E}/1`, `Table 2=${E}/2`], wrong: ["1: text"] },
  { is: "a number with Arabic digits above links", list: rows("طاولة ١\tقريبا", `طاولة ٢\t${E}/2`, `طاولة ٣\t${E}/3`), codes: [`طاولة ٢=${E}/2`, `طاولة ٣=${E}/3`], wrong: ["1: text"] },
  // Nothing tells the names. The page shows the two columns with an example.
  { is: "the ID first, without a heading", list: rows("1001,Sara Ali", "1002,Omar Saleh"), codes: ["1001=Sara Ali", "1002=Omar Saleh"] },
  { is: "questions, and no heading", list: rows("Your name?,Text field", "Your room?,Number field"), codes: ["Your name?=Text field", "Your room?=Number field"] },
  { is: "a row without its text", list: rows("Printer,SN-001", "Scanner,SN-002", "Kitchen"), codes: ["Printer=SN-001", "Scanner=SN-002"], wrong: ["3: no-content"] },
  { is: "a row number, a device, and its serial number", list: rows("No.\tDevice\tSerial number", "1\tPrinter\tSN-1"), codes: ["Printer=SN-1"] },
  { is: "a person, a room, and a code", list: rows("Employee\tRoom\tCode", "Sara\t101\tA-1"), codes: ["Sara=A-1"] },
  { is: "the serial number first (heading)", list: rows("Serial number\tDevice\tFloor", "SN-1\tPrinter\t2"), codes: ["Printer=SN-1"] },

  // Rows that need a look of the user.
  { is: "a name in one line, and its link in the next one", list: rows("Table 1", `${E}/1`, "Table 2", `${E}/2`), codes: [`=${E}/1`, `=${E}/2`], wrong: ["1: text", "3: text"] },
  { is: "one link below many texts", list: rows("A,SN-1", "B,SN-2", "C,SN-3", `D,${E}/4`), codes: [`D=${E}/4`], wrong: ["1: text", "2: text", "3: text"] },
  { is: "an email address in the first row", list: rows("Sara,sara@example.com", "Omar,mailto:omar@example.com"), codes: ["Omar=mailto:omar@example.com"], wrong: ["1: text"] },
  { is: "a comma in a name, and a wrong link", list: rows(`Table 7,${E}/7`, `Table 8,${E}/8`, `Table 9, garden,${E}/9`, "Table 10,htps://example.com/10", `Table 11,${E}/11`), codes: [`Table 7=${E}/7`, `Table 8=${E}/8`, `Table 11=${E}/11`], wrong: ["3: other-column", "4: link-error"] },
  { is: "a text in a list of links", list: rows(`A,${E}/1`, `B,${E}/2`, "C,SN-00123"), codes: [`A=${E}/1`, `B=${E}/2`], wrong: ["3: text"] },
  { is: "a link without its end", list: rows(`A,${E}/a-very-lo…`, `B,${E}/2`), codes: [`B=${E}/2`], wrong: ["1: not-a-link"] },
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
  // The commas can be in the links, or the heading does not name the last column.
  { is: "a comma in each link below two titles", list: rows("Name,Link", `A,${E}/cart?ids=11,12`, `B,${E}/cart?ids=21,22`), row: 2, asks: [`${E}/cart?ids=11`, `${E}/cart?ids=11,12`], codes: [`A=${E}/cart?ids=11`, `B=${E}/cart?ids=21`], last: [`A=${E}/cart?ids=11,12`, `B=${E}/cart?ids=21,22`] },
  { is: "a number in each row after the last title", list: rows("Name,Link", `A,${E}/a,5`, `B,${E}/b,7`), row: 2, asks: [`${E}/a`, `${E}/a,5`], codes: [`A=${E}/a`, `B=${E}/b`], last: [`A=${E}/a,5`, `B=${E}/b,7`] },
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
  { is: "a page and a Wi-Fi code", list: rows(`Room 1,${E}/1,${WIFI}`, `Room 2,${E}/2,${WIFI}`), row: 1, asks: [`${E}/1`, WIFI], codes: [`Room 1=${E}/1`, `Room 2=${E}/2`], last: [`Room 1=${WIFI}`, `Room 2=${WIFI}`] },
  { is: "a website and a menu", list: rows("Name\tWebsite\tMenu", `Cafe 1\t${E}/1\t${E}/menu/1`, `Cafe 2\t${E}/2\t${E}/menu/2`), row: 2, asks: [`${E}/1`, `${E}/menu/1`], heads: ["Website", "Menu"], codes: [`Cafe 1=${E}/1`, `Cafe 2=${E}/2`], last: [`Cafe 1=${E}/menu/1`, `Cafe 2=${E}/menu/2`] },
  { is: "a menu and a website", list: rows("Name\tMenu\tWebsite", `Cafe\t${E}/menu\t${E}`), row: 2, asks: [`${E}/menu`, E], heads: ["Menu", "Website"], codes: [`Cafe=${E}/menu`], last: [`Cafe=${E}`] },
  { is: "a website and a file", list: rows("Property,Website,Brochure PDF", `House,${E}/1,${E}/1.pdf`), row: 2, asks: [`${E}/1`, `${E}/1.pdf`], heads: ["Website", "Brochure PDF"], codes: [`House=${E}/1`], last: [`House=${E}/1.pdf`] },
  { is: "a link and a form", list: rows("Name\tLink\tFeedback form", `Room 1\t${E}/1\t${E}/form`), row: 2, asks: [`${E}/1`, `${E}/form`], heads: ["Link", "Feedback form"], codes: [`Room 1=${E}/1`], last: [`Room 1=${E}/form`] },
  { is: "a link and a review", list: rows("Name\tURL\tGoogle review", `Shop\t${E}/1\t${E}/review`), row: 2, asks: [`${E}/1`, `${E}/review`], heads: ["URL", "Google review"], codes: [`Shop=${E}/1`], last: [`Shop=${E}/review`] },
  { is: "a link and a review (Arabic)", list: rows("الاسم\tالرابط\tالتقييم", `فرع 1\t${E}/1\t${E}/review`), row: 2, asks: [`${E}/1`, `${E}/review`], heads: ["الرابط", "التقييم"], codes: [`فرع 1=${E}/1`], last: [`فرع 1=${E}/review`] },
  { is: "a site and a menu, and the name in no heading (Arabic)", list: rows("الفرع\tالموقع\tقائمة الطعام", `فرع 1\t${E}/1\t${E}/menu`), row: 2, asks: [`${E}/1`, `${E}/menu`], heads: ["الموقع", "قائمة الطعام"], codes: [`فرع 1=${E}/1`], last: [`فرع 1=${E}/menu`] },
  { is: "a site before the name, and a menu", list: rows("الموقع\tالفرع\tقائمة الطعام", `${E}/1\tفرع 1\t${E}/menu`), row: 2, asks: [`${E}/1`, `${E}/menu`], heads: ["الموقع", "قائمة الطعام"], codes: [`فرع 1=${E}/1`], last: [`فرع 1=${E}/menu`] },
  { is: "a link, a name, and a link", list: rows(`${E}/admin/1\tTable 1\t${E}/1`, `${E}/admin/2\tTable 2\t${E}/2`), row: 1, asks: [`${E}/admin/1`, `${E}/1`], codes: [`Table 1=${E}/admin/1`, `Table 2=${E}/admin/2`], last: [`Table 1=${E}/1`, `Table 2=${E}/2`] },
  { is: "a website without https:// and a menu", list: rows("Name\tWebsite\tMenu", `Cafe\tcafe.example.com\t${E}/menu`), row: 2, asks: ["cafe.example.com", `${E}/menu`], heads: ["Website", "Menu"], codes: ["Cafe=https://cafe.example.com"], last: [`Cafe=${E}/menu`] },
  { is: "a second link that some rows do not have", list: rows("Name\tWebsite\tMenu", `A\t${E}/a\t`, `B\t${E}/b\t${E}/menu/b`, `C\t${E}/c\t${E}/menu/c`), row: 3, asks: [`${E}/b`, `${E}/menu/b`], heads: ["Website", "Menu"], codes: [`A=${E}/a`, `B=${E}/b`, `C=${E}/c`], last: [`B=${E}/menu/b`, `C=${E}/menu/c`] },
  { is: "a serial number and a picture", list: rows("Serial number\tPhoto", `SN-1\t${E}/1.jpg`), row: 2, asks: ["SN-1", `${E}/1.jpg`], heads: ["Serial number", "Photo"], codes: ["=SN-1"], last: [`SN-1=${E}/1.jpg`] },
  { is: "two titles for a link", list: rows("Name\tWebsite\tMenu link", `Bar\t${E}\t${E}/menu`), row: 2, asks: [E, `${E}/menu`], heads: ["Website", "Menu link"], codes: [`Bar=${E}`], last: [`Bar=${E}/menu`] },
  { is: "an email with commas in its text", list: rows("Help,mailto:help@example.com?subject=Hello, room 5", "Shop,mailto:shop@example.com"), row: 1, asks: ["mailto:help@example.com?subject=Hello", "mailto:help@example.com?subject=Hello, room 5"], codes: ["Help=mailto:help@example.com?subject=Hello", "Shop=mailto:shop@example.com"], last: ["Help=mailto:help@example.com?subject=Hello, room 5", "Shop=mailto:shop@example.com"] },
  { is: "three columns with texts", list: rows("Printer\tSN-001\tFloor 2", "Scanner\tSN-002\tFloor 3"), row: 1, asks: ["Printer", "SN-001", "Floor 2"], codes: ["SN-001=Printer", "SN-002=Scanner"], last: ["Printer=Floor 2", "Scanner=Floor 3"] },
  { is: "guests, tables, and meals", list: rows("Guest\tTable\tMeal", "Sara Ali\t5\tFish", "Omar Saleh\t7\tBeef"), row: 2, asks: ["Sara Ali", "5", "Fish"], heads: ["Guest", "Table", "Meal"], codes: ["5=Sara Ali", "7=Omar Saleh"], last: ["Sara Ali=Fish", "Omar Saleh=Beef"] },
  { is: "a name, and two usual words", list: rows("Item name\tRoom\tLabel", "Desk\tHall\tnew", "Lamp\tOffice\told"), row: 2, asks: ["Hall", "new"], heads: ["Room", "Label"], codes: ["Desk=Hall", "Lamp=Office"], last: ["Desk=new", "Lamp=old"] },
  { is: "employees with an email address", list: rows("Employee\tDepartment\tEmail", "Sara\tSales\tsara@example.com", "Omar\tHelp\tomar@example.com"), row: 2, asks: ["Sara", "Sales", "sara@example.com"], heads: ["Employee", "Department", "Email"], codes: ["Sales=Sara", "Help=Omar"], last: ["Sara=sara@example.com", "Omar=omar@example.com"] },
  { is: "furniture with three columns", list: rows("Table\tOak\tHall", "Chair\tPine\tRoof", "Lamp\tSteel\tBar"), row: 2, asks: ["Chair", "Pine", "Roof"], codes: ["Oak=Table", "Pine=Chair", "Steel=Lamp"], last: ["Table=Hall", "Chair=Roof", "Lamp=Bar"] },
  { is: "six columns with texts", list: rows("a1\tb1\tc1\td1\te1\tf1", "a2\tb2\tc2\td2\te2\tf2"), row: 1, asks: ["a1", "b1", "c1", "d1", "e1", "f1"], codes: ["b1=a1", "b2=a2"], last: ["a1=f1", "a2=f2"] },
  { is: "names and texts with commas", list: rows("Card 1, Happy birthday, Sara!", "Card 2, Congratulations, Omar, and good luck"), row: 1, asks: ["Card 1, Happy birthday, Sara!", "Happy birthday", "Happy birthday, Sara!"], codes: ["=Card 1, Happy birthday, Sara!", "=Card 2, Congratulations, Omar, and good luck"], last: ["Card 1=Happy birthday, Sara!", "Card 2=Congratulations, Omar, and good luck"] },
  { is: "names and texts with the same number of commas (Arabic)", list: rows("غرفة 1، أهلًا بكم، كلمة السر 1234", "غرفة 2، أهلًا بكم، كلمة السر 5678"), row: 1, asks: ["غرفة 1", "أهلًا بكم", "أهلًا بكم، كلمة السر 1234", "كلمة السر 1234"], codes: ["أهلًا بكم=غرفة 1", "أهلًا بكم=غرفة 2"], last: ["غرفة 1=كلمة السر 1234", "غرفة 2=كلمة السر 5678"] },
  { is: "a column that most rows do not have", list: rows("Printer\tSN-001\tFloor 2\tnew", "Scanner\tSN-002\tFloor 3\t", "Screen\tSN-003\tFloor 1\t"), row: 1, asks: ["Printer", "SN-001", "Floor 2"], codes: ["SN-001=Printer", "SN-002=Scanner", "SN-003=Screen"], last: ["Printer=Floor 2", "Scanner=Floor 3", "Screen=Floor 1"] },
  { is: "texts with a comma in some rows", list: rows("Ali, Sara", "Omar"), row: 1, asks: ["Ali, Sara", "Sara"], codes: ["=Ali, Sara", "=Omar"], last: ["Ali=Sara"] },
  { is: "a text with a comma below two titles", list: rows("Name,Content", "Box,Keep dry, do not open", "Cup,Fragile"), row: 2, asks: ["Keep dry", "Keep dry, do not open"], codes: ["Box=Keep dry", "Cup=Fragile"], last: ["Box=Keep dry, do not open", "Cup=Fragile"] },
];

const show = ({ rows: codes }: ReadList) => codes.map(({ name, content }) => `${name}=${content}`);
const showWrong = ({ wrongRows }: ReadList) => wrongRows.map(({ number, problem }) => `${number}: ${problem}`);

describe("lists with one meaning", () => {
  it.each([...SURE, ...ASKS.filter(({ asks }) => !asks)])("$is", ({ list, codes, wrong = [], choices, hasBox }) => {
    // The same list from a Windows file.
    for (const text of [list, `\ufeff${list}\n`]) {
      const read = readList(text, choices);
      expect(read.question?.options).toBeUndefined();
      expect(show(read)).toEqual(codes);
      expect(showWrong(read)).toEqual(wrong);
      if (hasBox) expect(read).toMatchObject({ hasHeading: false, mayHaveHeading: true });
    }
  });
});

describe("lists with a question", () => {
  it.each(ASKS.filter(({ asks }) => asks))("$is", ({ list, codes, last, asks, heads, row }) => {
    const { question } = readList(list);
    expect(question?.options.map(({ examples }) => examples[0].content)).toEqual(asks);
    expect(question?.rows.map(({ number }) => number)).toEqual([row]);
    expect(question?.options.map(({ heading }) => heading)).toEqual(heads ?? asks?.map(() => ""));
    expect(question?.answer).toBe(-1);
    const answers = question!.options.map(({ reading }) => readList(list, { answer: reading }));
    expect(answers.map((read) => read.question?.answer)).toEqual(answers.map((_, index) => index));
    expect(show(answers[0])).toEqual(codes);
    expect(show(answers.at(-1)!)).toEqual(last);
  });

  it("has a content in each answer when no row has all of them", () => {
    const { question } = readList(rows("Red\tSmall\t", "Blue\t\tCotton", "\tLarge\tSilk"));
    expect(question?.options.map(({ examples }) => examples.map(({ content }) => content))).toEqual([["Red"], ["Small"]]);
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
    page: (i: number) => `https://shop.example.com/${i}`,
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
              if (shown.some((contents) => /^\n|^$/.test(contents))) expect.fail(`No content:\n${list}`);
            }
          }
        }
      }
    }
  });
});
