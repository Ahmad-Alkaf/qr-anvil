import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { isCompletePng } from "@/lib/logo-image";

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return new Uint8Array(bytes).buffer;
}

const image = sharp({
  create: { width: 64, height: 64, channels: 4, background: "#7c2d12" },
});

describe("isCompletePng", () => {
  it("accepts a full PNG file, also with other data after its end", async () => {
    const png = await image.clone().png().toBuffer();
    expect(isCompletePng(toArrayBuffer(png))).toBe(true);
    expect(isCompletePng(toArrayBuffer(Buffer.concat([png, Buffer.from("more")])))).toBe(true);
  });

  it("refuses a PNG file that is cut off at any place", async () => {
    const png = await image.clone().png().toBuffer();
    for (let length = 9; length < png.length; length++) {
      expect(isCompletePng(toArrayBuffer(png.subarray(0, length)))).toBe(false);
    }
  });

  it("leaves the other types to the browser", async () => {
    const jpeg = await image.clone().jpeg().toBuffer();
    expect(isCompletePng(toArrayBuffer(jpeg))).toBe(true);
    expect(isCompletePng(new ArrayBuffer(0))).toBe(true);
  });
});
