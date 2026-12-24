import {
  BinaryBitmap,
  DecodeHintType,
  HybridBinarizer,
  QRCodeReader,
  RGBLuminanceSource,
} from "@zxing/library";
import sharp from "sharp";

/** Reads a QR code image as a scanner does, and returns its text. */
export async function decodeQRImage(image: Buffer): Promise<string> {
  const { data, info } = await sharp(image)
    .flatten({ background: "#ffffff" })
    .extend({ top: 40, bottom: 40, left: 40, right: 40, background: "#ffffff" })
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const source = new RGBLuminanceSource(
    new Uint8ClampedArray(data),
    info.width,
    info.height,
  );
  return new QRCodeReader()
    .decode(
      new BinaryBitmap(new HybridBinarizer(source)),
      new Map([[DecodeHintType.PURE_BARCODE, true]]),
    )
    .getText();
}
