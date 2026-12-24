import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { QRCodeActions } from "@/components/dashboard/qr-code-actions";
import { DEFAULT_LOGO_MARGIN, DEFAULT_LOGO_OVERSCAN, DEFAULT_LOGO_SIZE } from "@/lib/qr";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));

function render(destinationUrl: string) {
  return renderToStaticMarkup(
    createElement(QRCodeActions, {
      id: "code-1",
      isDirect: false,
      name: null,
      destinationUrl,
      type: "WHATSAPP",
      qrData: "https://qr-anvil.com/r/abc",
      fgColor: "#000000",
      bgColor: "#FFFFFF",
      errorCorrection: "M",
      style: {
        dotType: "square",
        cornerSquareType: "square",
        cornerDotType: "square",
        logoSize: DEFAULT_LOGO_SIZE,
        logoMargin: DEFAULT_LOGO_MARGIN,
        logoOverscan: DEFAULT_LOGO_OVERSCAN,
      },
      logoImage: null,
    }),
  );
}

describe("the edit form of a tracked code", () => {
  it("tells how to change the number of a WhatsApp link only", () => {
    expect(render("https://wa.me/447700900123?text=Hi")).toContain("another WhatsApp number");
    expect(render("https://example.com/wa.me/")).not.toContain("WhatsApp number");
  });
});
