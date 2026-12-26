import { crc32 } from "node:zlib";
import { describe, expect, it } from "vitest";
import { getFileNames, toFileName } from "@/lib/bulk/file-names";
import { createZip, getCrc32 } from "@/lib/bulk/zip";

const encode = (text: string) => new TextEncoder().encode(text);

/** Reads the directory at the end, and then each file, as a ZIP program does. */
function readZip(file: Buffer) {
  const end = file.length - 22;
  expect(file.readUInt32LE(end)).toBe(0x06054b50);
  const count = file.readUInt16LE(end + 10);
  let position = file.readUInt32LE(end + 16);
  expect(position + file.readUInt32LE(end + 12)).toBe(end);
  return Array.from({ length: count }, () => {
    expect(file.readUInt32LE(position)).toBe(0x02014b50);
    const flags = file.readUInt16LE(position + 8);
    const time = file.readUInt16LE(position + 12);
    const day = file.readUInt16LE(position + 14);
    const crc = file.readUInt32LE(position + 16);
    const size = file.readUInt32LE(position + 24);
    const nameLength = file.readUInt16LE(position + 28);
    const local = file.readUInt32LE(position + 42);
    const name = file.toString("utf8", position + 46, position + 46 + nameLength);
    position += 46 + nameLength;
    expect(file.readUInt32LE(local)).toBe(0x04034b50);
    expect(file.toString("utf8", local + 30, local + 30 + nameLength)).toBe(name);
    const start = local + 30 + nameLength;
    const data = file.subarray(start, start + size);
    expect(crc32(data)).toBe(crc);
    return { name, data: data.toString("utf8"), flags, time, day };
  });
}

describe("createZip", () => {
  it("writes files that a ZIP program reads, with UTF-8 names", () => {
    const files = [
      { name: "Table 1.png", data: encode("one") },
      { name: "طاولة ١.png", data: encode("") },
      { name: "list.csv", data: encode("\ufeffa,b\r\n") },
    ];
    const zip = Buffer.concat(createZip(files, new Date(2026, 11, 26, 13, 45, 31)));
    const read = readZip(zip);
    expect(read.map(({ name }) => name)).toEqual(files.map(({ name }) => name));
    expect(read.map(({ data }) => data)).toEqual(["one", "", "\ufeffa,b\r\n"]);
    for (const { flags, time, day } of read) {
      expect(flags & 0x0800).toBe(0x0800);
      expect([time >> 11, (time >> 5) & 63, (time & 31) * 2]).toEqual([13, 45, 30]);
      expect([(day >> 9) + 1980, (day >> 5) & 15, day & 31]).toEqual([2026, 12, 26]);
    }
  });

  it("writes an empty ZIP file", () => {
    expect(readZip(Buffer.concat(createZip([], new Date())))).toEqual([]);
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

  it("names a row without a name by its number and content", () => {
    expect(getFileNames([row(3, ""), row(4, "", "SN/001", false), row(5, "???")])).toEqual([
      "3 example.com-menu",
      "4 SN-001",
      "5 example.com-menu",
    ]);
  });
});
