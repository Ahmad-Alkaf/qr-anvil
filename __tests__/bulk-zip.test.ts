import { describe, expect, it } from "vitest";
import { getFileNames, toFileName } from "@/lib/bulk/file-names";
import { createZip, getCrc32 } from "@/lib/bulk/zip";
import { readZip } from "./helpers/zip";

const encode = (text: string) => new TextEncoder().encode(text);

describe("createZip", () => {
  it("writes files that a ZIP program reads, with UTF-8 names", () => {
    const files = [
      { name: "Table 1.png", data: encode("one") },
      { name: "طاولة ١.png", data: encode("") },
      { name: "list.csv", data: encode("\ufeffa,b\r\n") },
    ];
    const zip = createZip(new Date(2026, 11, 26, 13, 45, 31));
    for (const { name, data } of files) zip.add(name, data);
    const read = readZip(Buffer.concat(zip.finish()));
    expect(read.map(({ name }) => name)).toEqual(files.map(({ name }) => name));
    expect(read.map(({ data }) => data.toString("utf8"))).toEqual(["one", "", "\ufeffa,b\r\n"]);
    for (const { flags, time, day } of read) {
      expect(flags & 0x0800).toBe(0x0800);
      expect([time >> 11, (time >> 5) & 63, (time & 31) * 2]).toEqual([13, 45, 30]);
      expect([(day >> 9) + 1980, (day >> 5) & 15, day & 31]).toEqual([2026, 12, 26]);
    }
  });

  it("writes an empty ZIP file", () => {
    expect(readZip(Buffer.concat(createZip(new Date()).finish()))).toEqual([]);
  });

  it("calculates the checksum of the format", () => {
    expect(getCrc32(encode("123456789"))).toBe(0xcbf43926);
  });
});

describe("file names", () => {
  const row = (number: number, name: string, content = "https://www.example.com/menu/", isLink = true) => ({
    number,
    name,
    content,
    isLink,
  });

  it("keeps a usual name, also in Arabic", () => {
    expect(getFileNames([row(1, "Table 1"), row(2, "طاولة 2")])).toEqual(["Table 1", "طاولة 2"]);
  });

  it("changes the marks and names that a system does not permit", () => {
    expect(toFileName('A/B: "C" <D>|?*\\')).toBe("A-B- -C- -D");
    expect(toFileName("../../etc")).toBe("etc");
    expect(toFileName("CON")).toBe("CON_");
    expect(toFileName("com1.txt")).toBe("com1_.txt");
    expect(toFileName("Contact")).toBe("Contact");
    expect(toFileName("name. ")).toBe("name");
    expect(toFileName("a\u202eb\u0000c")).toBe("ab-c");
  });

  it("makes long names short without a broken letter", () => {
    const name = toFileName("م".repeat(255));
    expect(new TextEncoder().encode(name).byteLength).toBeLessThanOrEqual(180);
    expect(name).toBe("م".repeat(90));
    expect(toFileName(`${"x".repeat(178)}👍👍`)).toBe("x".repeat(178));
  });

  it("gives each row its own name, also when only capital letters are different", () => {
    const names = getFileNames([row(1, "Table"), row(2, "table"), row(3, "Table (2)"), row(4, "Table")]);
    expect(names).toEqual(["Table", "table (2)", "Table (2) (2)", "Table (3)"]);
    expect(new Set(names.map((name) => name.toLowerCase())).size).toBe(4);
  });

  it("gives two writings of the same letters different names", () => {
    // On a Mac, the second file would go over the first one.
    const names = getFileNames([row(1, "Caf\u00e9"), row(2, "Cafe\u0301")]);
    expect(names).toEqual(["Caf\u00e9", "Caf\u00e9 (2)"]);
  });

  it("names a row without a name by its number and content", () => {
    expect(getFileNames([row(3, ""), row(4, "", "SN/001", false), row(5, "???")])).toEqual([
      "3 example.com-menu",
      "4 SN-001",
      "5 example.com-menu",
    ]);
  });
});
