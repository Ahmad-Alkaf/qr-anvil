import { describe, expect, it } from "vitest";
import { decodeListFile, readListFile } from "@/lib/bulk/list-file";

const TEXT = "طاولة 1,https://example.com/1";

function utf16(text: string, isLittle: boolean) {
  const bytes = new Uint8Array(2 + text.length * 2);
  const view = new DataView(bytes.buffer);
  view.setUint16(0, 0xfeff, isLittle);
  Array.from(text).forEach((letter, index) =>
    view.setUint16(2 + index * 2, letter.charCodeAt(0), isLittle),
  );
  return bytes;
}

describe("decodeListFile", () => {
  it("reads UTF-8 with and without the byte order mark, and UTF-16", () => {
    const utf8 = new TextEncoder().encode(TEXT);
    const marked = new TextEncoder().encode(`\ufeff${TEXT}`);
    for (const bytes of [utf8, marked, utf16(TEXT, true), utf16(TEXT, false)]) {
      expect(decodeListFile(bytes)).toEqual({ text: TEXT, isGuess: false });
    }
  });

  it("reads the old Windows letters, and tells that it is a guess", () => {
    // "طاولة" in windows-1256.
    const arabic = new Uint8Array([0xd8, 0xc7, 0xe6, 0xe1, 0xc9, 0x2c, 0x31]);
    expect(decodeListFile(arabic)).toEqual({ text: "طاولة,1", isGuess: true });
    // "Café,Süd" in windows-1252.
    const latin = new Uint8Array([0x43, 0x61, 0x66, 0xe9, 0x2c, 0x53, 0xfc, 0x64]);
    expect(decodeListFile(latin)).toEqual({ text: "Café,Süd", isGuess: true });
  });

  it("gives the line ends that a text field has", () => {
    const bytes = new TextEncoder().encode("A,1\r\nB,2\rC,3\n");
    expect(decodeListFile(bytes).text).toBe("A,1\nB,2\nC,3\n");
  });

  it("refuses an Excel file and another binary file", () => {
    const refuse = (bytes: number[]) => () => decodeListFile(new Uint8Array(bytes));
    expect(refuse([0x50, 0x4b, 3, 4, 0, 0])).toThrow("spreadsheet");
    expect(refuse([0xd0, 0xcf, 0x11, 0xe0])).toThrow("spreadsheet");
    expect(refuse([0x89, 0x50, 0x4e, 0x47, 0, 1])).toThrow("not-text");
  });

  it("refuses a large file", async () => {
    const large = new Uint8Array(1024 * 1024 + 1).fill(65);
    await expect(readListFile(new File([large], "list.csv"))).rejects.toMatchObject({
      problem: "too-large",
    });
    large.set([0x50, 0x4b, 3, 4]);
    await expect(readListFile(new File([large], "list.xlsx"))).rejects.toMatchObject({
      problem: "spreadsheet",
    });
  });
});
