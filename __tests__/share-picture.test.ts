import { afterEach, describe, expect, it, vi } from "vitest";
import { canSharePicture, isMobileSafari, sharePicture } from "@/lib/share-picture";

const PICTURE = new Blob(["picture"], { type: "image/png" });

function stubDevice(isTouch: boolean, navigator: object) {
  vi.stubGlobal("window", {
    matchMedia: (query: string) => ({ matches: query === "(pointer: coarse)" && isTouch }),
  });
  vi.stubGlobal("navigator", navigator);
}
afterEach(() => vi.unstubAllGlobals());

describe("canSharePicture", () => {
  const canShare = ({ files }: ShareData) => files?.[0].type === "image/png";

  it("is true only on a touch device that accepts a PNG file", () => {
    stubDevice(true, { canShare });
    expect(canSharePicture()).toBe(true);
    stubDevice(false, { canShare });
    expect(canSharePicture()).toBe(false);
    stubDevice(true, { canShare: () => false });
    expect(canSharePicture()).toBe(false);
    stubDevice(true, {});
    expect(canSharePicture()).toBe(false);
  });
});

describe("sharePicture", () => {
  it("gives the share sheet only the picture", async () => {
    const share = vi.fn<(data: ShareData) => Promise<void>>(async () => {});
    stubDevice(true, { share });
    expect(await sharePicture(PICTURE, "code.png")).toBe("shared");
    const data = share.mock.calls[0][0];
    expect(Object.keys(data)).toEqual(["files"]);
    expect(data.files).toHaveLength(1);
    expect(data.files?.[0]).toMatchObject({ name: "code.png", type: "image/png" });
    expect(await data.files?.[0].text()).toBe("picture");
  });

  it.each([
    ["AbortError", "closed"],
    ["NotAllowedError", "failed"],
    ["InvalidStateError", "failed"],
  ])("answers %s with %s", async (name, result) => {
    stubDevice(true, {
      share: async () => {
        throw new DOMException("No", name);
      },
    });
    expect(await sharePicture(PICTURE, "code.png")).toBe(result);
  });

  it("answers also when the browser has no share sheet", async () => {
    stubDevice(true, {});
    expect(await sharePicture(PICTURE, "code.png")).toBe("failed");
  });
});

describe("isMobileSafari", () => {
  const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15";
  const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15";
  const APPLE = "Apple Computer, Inc.";

  it.each([
    ["iPhone", true, APPLE, `${IPHONE} (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1`, true],
    ["iPad", true, APPLE, `${MAC} (KHTML, like Gecko) Version/18.0 Safari/605.1.15`, true],
    ["Mac", false, APPLE, `${MAC} (KHTML, like Gecko) Version/18.0 Safari/605.1.15`, false],
    ["Chrome on iPhone", true, APPLE, `${IPHONE} (KHTML, like Gecko) CriOS/143.0.0.0 Mobile/15E148 Safari/604.1`, false],
    ["Edge on iPhone", true, APPLE, `${IPHONE} (KHTML, like Gecko) Version/18.0 EdgiOS/143.0.0.0 Mobile/15E148 Safari/604.1`, false],
    ["a page in another app", true, APPLE, `${IPHONE} (KHTML, like Gecko) Mobile/15E148 Instagram 300.0`, false],
    ["Android", true, "Google Inc.", "Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36", false],
  ])("%s", (_name, isTouch, vendor, userAgent, expected) => {
    stubDevice(isTouch, { vendor, userAgent });
    expect(isMobileSafari()).toBe(expected);
  });
});
