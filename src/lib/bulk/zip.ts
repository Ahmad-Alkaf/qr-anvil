/**
 * Writes a ZIP file. The files in it are not compressed: PNG files are already
 * compressed. The names are UTF-8, and bit 11 of the flags tells that.
 *
 * Format: https://pkware.cachefly.net/webdocs/casestudies/APPNOTE.TXT
 */

const UTF8_NAMES = 0x0800;
/** Version 1.0: the oldest one is sufficient for files without compression. */
const VERSION = 10;
/** The number of files is a value of 2 bytes. */
const MAX_ENTRIES = 0xffff;

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, byte) => {
  let value = byte;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value;
});

export function getCrc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Writes one file after the other, so that a long list gives no long stop at
 * its end. The date is the local time, as other ZIP programs write it. */
export function createZip(date: Date) {
  const time =
    (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  const day =
    (Math.max(0, date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();

  const files: Uint8Array<ArrayBuffer>[] = [];
  const directory: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;

  const add = (name: string, data: Uint8Array<ArrayBuffer>) => {
    if (directory.length === MAX_ENTRIES) throw new Error("Too many files for one ZIP file");
    const nameBytes = new TextEncoder().encode(name);
    // The same fields are in front of the file and in the directory.
    const fields: [value: number, bytes: 2 | 4][] = [
      [VERSION, 2],
      [UTF8_NAMES, 2],
      [0, 2], // no compression
      [time, 2],
      [day, 2],
      [getCrc32(data), 4],
      [data.length, 4],
      [data.length, 4],
      [nameBytes.length, 2],
      [0, 2], // no extra field
    ];
    files.push(toBytes([[0x04034b50, 4], ...fields], nameBytes), data);
    directory.push(
      toBytes(
        [
          [0x02014b50, 4],
          [VERSION, 2],
          ...fields,
          [0, 2], // no comment
          [0, 2], // disk number
          [0, 2], // internal attributes
          [0, 4], // external attributes
          [offset, 4],
        ],
        nameBytes,
      ),
    );
    offset += 30 + nameBytes.length + data.length;
  };

  /** The parts of the full file, for `new Blob(parts)`. */
  const finish = (): Uint8Array<ArrayBuffer>[] => {
    const directorySize = directory.reduce((sum, { length }) => sum + length, 0);
    const end = toBytes([
      [0x06054b50, 4],
      [0, 2],
      [0, 2],
      [directory.length, 2],
      [directory.length, 2],
      [directorySize, 4],
      [offset, 4],
      [0, 2],
    ]);
    return [...files, ...directory, end];
  };

  return { add, finish };
}

function toBytes(
  fields: [value: number, bytes: 2 | 4][],
  name: Uint8Array = new Uint8Array(),
): Uint8Array<ArrayBuffer> {
  const size = fields.reduce((sum, [, bytes]) => sum + bytes, 0);
  const result = new Uint8Array(size + name.length);
  const view = new DataView(result.buffer);
  let position = 0;
  for (const [value, bytes] of fields) {
    if (bytes === 2) view.setUint16(position, value, true);
    else view.setUint32(position, value, true);
    position += bytes;
  }
  result.set(name, size);
  return result;
}
