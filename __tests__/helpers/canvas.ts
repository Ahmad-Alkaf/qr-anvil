import { crc32, deflateSync } from "node:zlib";

/**
 * A canvas for Node.js, with the functions that the codes of a list use. It
 * draws rectangles as pixels, so that a test can read a code. It cannot draw
 * letters: it writes the bytes of a text as black and white pixels, and
 * `readDrawnTexts` finds them again.
 */
class FakeContext {
  fillStyle = "#000000";
  font = "";
  direction = "";
  textAlign = "";
  textBaseline = "";
  imageSmoothingQuality = "";
  private boxes: [number, number, number, number][] = [];
  private textCount = 0;

  constructor(private readonly canvas: FakeCanvas) {}

  reset() {
    this.textCount = 0;
  }

  fillRect(x: number, y: number, width: number, height: number) {
    this.paint(x, y, width, height);
  }

  beginPath() {
    this.boxes = [];
  }

  rect(x: number, y: number, width: number, height: number) {
    this.boxes.push([x, y, width, height]);
  }

  fill() {
    for (const box of this.boxes) this.paint(...box);
  }

  /** A logo is only a gray box. */
  drawImage(_image: unknown, x: number, y: number, width: number, height: number) {
    this.paint(x, y, width, height, [128, 128, 128]);
  }

  measureText(text: string) {
    return { width: Array.from(text).length * 50 };
  }

  fillText(text: string) {
    const bytes = Buffer.from(JSON.stringify([this.direction, text]));
    const row = this.textCount++;
    const bits = [...Buffer.from([bytes.length >> 8, bytes.length & 255]), ...bytes].flatMap((byte) =>
      Array.from({ length: 8 }, (_, bit) => (byte >> (7 - bit)) & 1),
    );
    if (bits.length > this.canvas.width) throw new Error(`No place for the text: ${text}`);
    bits.forEach((bit, x) => this.paint(x, row, 1, 1, bit ? [0, 0, 0] : [255, 255, 255]));
  }

  getImageData() {
    return { data: this.canvas.pixels };
  }

  private paint(
    x: number,
    y: number,
    width: number,
    height: number,
    color = [1, 3, 5].map((start) => Number.parseInt(this.fillStyle.slice(start, start + 2), 16)),
  ) {
    const { pixels, width: side, height: rows } = this.canvas;
    for (let row = Math.round(y); row < Math.min(rows, Math.round(y + height)); row++) {
      for (let column = Math.round(x); column < Math.min(side, Math.round(x + width)); column++) {
        pixels.set([...color, 255], (row * side + column) * 4);
      }
    }
  }
}

export class FakeCanvas {
  pixels = new Uint8ClampedArray();
  private size = [0, 0];
  private readonly context = new FakeContext(this);

  get width() {
    return this.size[0];
  }

  set width(value: number) {
    this.resize(value, this.size[1]);
  }

  get height() {
    return this.size[1];
  }

  set height(value: number) {
    this.resize(this.size[0], value);
  }

  private resize(width: number, height: number) {
    this.size = [width, height];
    this.pixels = new Uint8ClampedArray(width * height * 4);
    this.context.reset();
  }

  getContext() {
    return this.context;
  }

  toBlob(done: (blob: Blob) => void) {
    setTimeout(() => done(new Blob([this.toPng()], { type: "image/png" })));
  }

  toDataURL() {
    return `data:image/png;base64,${this.toPng().toString("base64")}`;
  }

  private toPng() {
    const { width, height } = this;
    const lines = Buffer.alloc(height * (width * 4 + 1));
    for (let row = 0; row < height; row++) {
      lines.set(this.pixels.subarray(row * width * 4, (row + 1) * width * 4), row * (width * 4 + 1) + 1);
    }
    const header = Buffer.alloc(13);
    header.writeUInt32BE(width, 0);
    header.writeUInt32BE(height, 4);
    header.set([8, 6], 8);
    const part = (type: string, data: Buffer) => {
      const body = Buffer.concat([Buffer.from(type), data]);
      const [length, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
      length.writeUInt32BE(data.length);
      sum.writeUInt32BE(crc32(body));
      return Buffer.concat([length, body, sum]);
    };
    return Buffer.concat([
      Buffer.from("\x89PNG\r\n\x1a\n", "latin1"),
      part("IHDR", header),
      part("IDAT", deflateSync(lines, { level: 1 })),
      part("IEND", Buffer.alloc(0)),
    ]);
  }
}

export interface DrawnText {
  direction: string;
  text: string;
}

/** The texts in a gray picture, with one byte for each pixel. */
export function readDrawnTexts(pixels: Uint8Array, width: number): DrawnText[] {
  const texts: DrawnText[] = [];
  for (let start = 0; start + width <= pixels.length; start += width) {
    const readBytes = (from: number, count: number) =>
      Buffer.from(
        Array.from({ length: count }, (_, index) => {
          const bits = pixels.subarray(start + (from + index) * 8, start + (from + index + 1) * 8);
          return bits.reduce((value, pixel) => value * 2 + (pixel < 128 ? 1 : 0), 0);
        }),
      );
    const length = readBytes(0, 2).readUInt16BE();
    if (length === 0) break;
    const [direction, text] = JSON.parse(readBytes(2, length).toString("utf8"));
    texts.push({ direction, text });
  }
  return texts;
}
