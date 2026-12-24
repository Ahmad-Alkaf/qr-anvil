import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ContentFields } from "@/components/ar/generator/content-fields";
import { FileHelp } from "@/components/ar/generator/file-help";
import { EMPTY_FORM, getFormContent, type ArQRType, type ContentForm } from "@/lib/ar/form";

/** The line below a field: the part that a screen reader reads at once, and
 * all of its text. */
function readNote(type: ArQRType, changes: Partial<ContentForm>, id: string) {
  const form = { ...EMPTY_FORM, ...changes };
  const html = renderToStaticMarkup(
    createElement(ContentFields, {
      type,
      form,
      content: getFormContent(type, form),
      showProblem: true,
      onChange: () => {},
      onLeave: () => {},
    }),
  );
  const note = new RegExp(`<div id="${id}-note".*?</div>`).exec(html)?.[0] ?? "";
  const live = /<p aria-live="polite"[^>]*>(.*?)<\/p>/.exec(note)?.[1] ?? "";
  const toText = (markup: string) => markup.replace(/<[^>]+>/g, "");
  return { live: toText(live), text: toText(note) };
}

describe("the line below a field", () => {
  it("does not announce a text that changes at each letter", () => {
    const link = readNote("URL", { link: "example.com/menu" }, "ar-link");
    expect(link.text).toContain("https://example.com/menu");
    expect(link.live).toBe("");
    const phone = readNote("WHATSAPP", { phoneCountry: "966", phone: "0501234567" }, "ar-phone");
    expect(phone.text).toContain("+966501234567");
    expect(phone.live).toBe("");
  });

  it("tells that a file can be private, below the address", () => {
    const { text } = readNote("URL", { link: "drive.google.com/file/d/1a" }, "ar-link");
    expect(text).toMatch(/^سيفتح الباركود: .*\/1aتأكد أن الملف متاح لكل من لديه الرابط/);
    const full = readNote("URL", { link: "https://drive.google.com/file/d/1a" }, "ar-link");
    expect(full.text).toMatch(/^تأكد أن الملف/);
  });

  it("announces an error, with the address to use", () => {
    const { live, text } = readNote("URL", { link: "الموقع: example.com" }, "ar-link");
    expect(live).toBe(text);
    expect(live).toContain("استخدم https://example.com");
  });

  it("asks for the service of an account name", () => {
    const { live } = readNote("URL", { link: "@salon_jeddah" }, "ar-link");
    expect(live).toMatch(/^هذا اسم حساب، وليس رابطًا\. اختر التطبيق:/);
    expect(live).toMatch(/انستقرامتيك توكسناب شاتX$/);
    // No service has such a name.
    const { text } = readNote("URL", { link: "@صالون" }, "ar-link");
    expect(text).toBe("هذا اسم حساب، وليس رابطًا. ألصق رابط الحساب كاملًا. ");
  });

  it("announces that the password has other digits", () => {
    const form = { wifiName: "Cafe", wifiPassword: "coffee١٢٣" };
    expect(readNote("WIFI", form, "ar-wifi-password").live).toContain("(123)");
  });
});

describe("the help for a file", () => {
  const render = (link: string, props: { showProblem: boolean; hasFileHelp?: boolean }) => {
    const form = { ...EMPTY_FORM, link };
    const content = getFormContent("URL", form);
    return renderToStaticMarkup(
      createElement(ContentFields, {
        type: "URL",
        form,
        content,
        onChange: () => {},
        onLeave: () => {},
        ...props,
      }),
    );
  };

  it("stays for the name of a file, and goes away with a link", () => {
    const generator = { showProblem: false, hasFileHelp: true };
    expect(render("", generator)).toContain("<details");
    expect(render("menu.pdf", generator)).toContain("<details");
    expect(render("example.com/menu.pdf", generator)).not.toContain("<details");
  });

  it("comes with the error on the page of a saved code, without the tip", () => {
    expect(render("menu.pdf", { showProblem: false })).not.toContain("<details");
    const html = render("menu.pdf", { showProblem: true });
    expect(html).toContain("هذا اسم ملف، وليس رابطًا.");
    expect(html).toContain("<details");
    expect(html).not.toContain("فاختر «باركود قابل للتعديل»");
  });

  it("has the steps of the app for a phone, and the ones of the page for a computer", () => {
    const html = renderToStaticMarkup(createElement(FileHelp));
    const lists = [...html.matchAll(/<ol class="([^"]*)">(.*?)<\/ol>/g)];
    expect(lists).toHaveLength(2);
    const [[, phoneClass, phone], [, computerClass, computer]] = lists;
    expect(phoneClass).toMatch(/ hidden pointer-coarse:block$/);
    expect(phone).toContain("«إدارة أذونات الوصول»");
    expect(computerClass).toMatch(/ pointer-coarse:hidden$/);
    expect(computer).toContain("«مشاركة»");
    for (const steps of [phone, computer]) expect(steps).toContain("«أي شخص لديه الرابط»");
  });
});
