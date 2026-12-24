const toFile = (parts: BlobPart[], name: string) =>
  new File(parts, name, { type: "image/png" });

const isTouchDevice = () => window.matchMedia("(pointer: coarse)").matches;

/** True on a phone or a tablet that can give a picture to its other apps.
 * Browser only. */
export function canSharePicture(): boolean {
  return isTouchDevice() && !!navigator.canShare?.({ files: [toFile([], "code.png")] });
}

/** "closed" when the user closed the share sheet. */
export type ShareResult = "shared" | "closed" | "failed";

/**
 * Opens the share sheet of the device with a PNG picture. Call it soon after a
 * tap: the browser permits it only for some seconds.
 *
 * The promise can stay open: iOS 15 does not end it after "Save Image".
 */
export async function sharePicture(picture: Blob, name: string): Promise<ShareResult> {
  try {
    // Only the file: with a title or a text, some apps drop the picture.
    await navigator.share({ files: [toFile([picture], name)] });
    return "shared";
  } catch (error) {
    return error instanceof Error && error.name === "AbortError" ? "closed" : "failed";
  }
}

/** Safari has "Version/18.0 Mobile/15E148 Safari/604.1", and on an iPad
 * "Version/18.0 Safari/605.1.15". The other browsers of iOS put their own name
 * between these parts. */
const SAFARI = /Version\/[\d.]+ (?:Mobile\/\w+ )?Safari\//;

/** True when a download goes to the folder "Downloads" of the Files app. */
export function isMobileSafari(): boolean {
  return (
    isTouchDevice() &&
    navigator.vendor === "Apple Computer, Inc." &&
    SAFARI.test(navigator.userAgent)
  );
}
