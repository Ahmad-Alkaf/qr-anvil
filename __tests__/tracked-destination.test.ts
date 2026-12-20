import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { getTrackableDestination, type QRTypeValue } from "@/lib/qr";
import { getTrackedDestination } from "@/lib/tracked-reservation";

describe("getTrackableDestination", () => {
  it("returns full http and https addresses", () => {
    expect(getTrackableDestination("URL", "https://example.com/page?a=1")).toBe(
      "https://example.com/page?a=1"
    );
    expect(getTrackableDestination("URL", "http://example.com")).toBe(
      "http://example.com"
    );
    expect(getTrackableDestination("PDF", "HTTPS://EXAMPLE.COM/file.pdf")).toBe(
      "HTTPS://EXAMPLE.COM/file.pdf"
    );
  });

  it("returns the wa.me address of a WhatsApp code", () => {
    expect(
      getTrackableDestination(
        "WHATSAPP",
        JSON.stringify({ phone: "+1 555 0100", message: "Hi" })
      )
    ).toBe("https://wa.me/15550100?text=Hi");
  });

  it("refuses text that the field turns into an address that does not parse", () => {
    // The URL field adds https:// after the first key, so a typed name with a
    // space becomes "https://my shop".
    expect(getTrackableDestination("URL", "https://my shop")).toBeNull();
    // The field keeps "https://" when the visitor deletes the address.
    expect(getTrackableDestination("URL", "https://")).toBeNull();
    expect(getTrackableDestination("URL", "https://example.com:99999")).toBeNull();
    expect(getTrackableDestination("URL", "https://exa<mple.com")).toBeNull();
  });

  it("refuses a host that Chrome escapes in place of an error", () => {
    // Chrome parses "https://my shop" as the host "my%20shop"; Node.js and
    // Safari refuse it. The browser must refuse it too.
    class ChromeURL {
      protocol = "https:";
      hostname = "my%20shop";
    }
    vi.stubGlobal("URL", ChromeURL);
    try {
      expect(getTrackableDestination("URL", "https://my shop")).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("accepts international, IP, and underscore hosts", () => {
    expect(getTrackableDestination("URL", "https://bücher.de/")).toBe("https://bücher.de/");
    expect(getTrackableDestination("URL", "https://192.168.0.1/x")).toBe(
      "https://192.168.0.1/x"
    );
    expect(getTrackableDestination("URL", "https://[::1]/x")).toBe("https://[::1]/x");
    expect(getTrackableDestination("URL", "https://my_shop.example.com")).toBe(
      "https://my_shop.example.com"
    );
  });

  it("refuses content that is not an http(s) address", () => {
    expect(getTrackableDestination("URL", "example.com")).toBeNull();
    expect(getTrackableDestination("URL", "ftp://example.com")).toBeNull();
    expect(getTrackableDestination("URL", "")).toBeNull();
  });

  it("refuses types that cannot be tracked", () => {
    expect(getTrackableDestination("PLAIN_TEXT", "https://example.com")).toBeNull();
    expect(getTrackableDestination("EMAIL", "https://example.com")).toBeNull();
  });
});

describe("the generator and the reservation API use the same check", () => {
  const cases: Array<[QRTypeValue, string]> = [
    ["URL", "https://example.com"],
    ["URL", "https://my shop"],
    ["URL", "https://"],
    ["URL", "https://w"],
    ["URL", "https://example.com:99999"],
    ["URL", "https://example.com/a path"],
    ["URL", "https://exa%20mple.com"],
    ["URL", "https://a!b.com"],
    ["URL", "https://bücher.de"],
    ["URL", "http:example.com"],
    ["URL", "https:\\\\example.com"],
    ["PDF", "https://example.com/file.pdf"],
    ["PDF", "https://exa mple.com/file.pdf"],
    ["WHATSAPP", JSON.stringify({ phone: "15550100" })],
    ["PLAIN_TEXT", "https://example.com"],
  ];

  it.each(cases)("%s %j", (type, content) => {
    const client = getTrackableDestination(type, content);
    let server: string | null;
    try {
      server = getTrackedDestination({ type, content });
    } catch (error) {
      expect(error).toMatchObject({ code: "INVALID_DESTINATION" });
      server = null;
    }
    expect(server).toBe(client);
  });
});
