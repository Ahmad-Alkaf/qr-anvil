import { crc32 } from "node:zlib";
import { expect } from "vitest";

/** Reads the directory at the end, and then each file, as a ZIP program does. */
export function readZip(file: Buffer) {
  const end = file.length - 22;
  expect(file.readUInt32LE(end)).toBe(0x06054b50);
  const count = file.readUInt16LE(end + 10);
  let position = file.readUInt32LE(end + 16);
  expect(position + file.readUInt32LE(end + 12)).toBe(end);
  return Array.from({ length: count }, () => {
    expect(file.readUInt32LE(position)).toBe(0x02014b50);
    // Old programs open only files that need version 2.0 or less.
    expect(file.readUInt16LE(position + 6)).toBeLessThanOrEqual(20);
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
    expect(file.readUInt16LE(local + 4)).toBeLessThanOrEqual(20);
    expect(file.toString("utf8", local + 30, local + 30 + nameLength)).toBe(name);
    const start = local + 30 + nameLength;
    const data = file.subarray(start, start + size);
    expect(crc32(data)).toBe(crc);
    return { name, data, flags, time, day };
  });
}
