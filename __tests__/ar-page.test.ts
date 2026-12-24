import { arSA } from "@clerk/localizations/ar-SA";
import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { arabicClerkText } from "@/lib/ar/clerk-text";
import { AR_COMPARISON, AR_DESCRIPTION, AR_FAQS, AR_STEPS, AR_TITLE } from "@/lib/ar/content";
import { SITE_URL } from "@/lib/constants";
import { AR_HOME_METADATA, arabicHomeJsonLd } from "@/lib/ar/seo";

interface Node {
  "@type": string;
  [key: string]: unknown;
}

describe("Arabic page", () => {
  it("has its own canonical address and Arabic share data", () => {
    expect(AR_HOME_METADATA.alternates?.canonical).toBe("/ar");
    expect(AR_HOME_METADATA.openGraph).toMatchObject({
      locale: "ar_SA",
      url: `${SITE_URL}/ar`,
      title: AR_TITLE,
      images: [{ url: "/og/ar.png", width: 1200, height: 630 }],
    });
    expect(existsSync("public/og/ar.png")).toBe(true);
  });

  it("has texts that fit in a search result", () => {
    expect(AR_TITLE.length).toBeLessThanOrEqual(60);
    expect(AR_DESCRIPTION.length).toBeLessThanOrEqual(200);
  });

  it("has structured data in Arabic with the questions of the page", () => {
    const { "@graph": nodes } = arabicHomeJsonLd() as unknown as { "@graph": Node[] };
    const get = (type: string) => nodes.find((node) => node["@type"] === type);
    expect(get("WebPage")).toMatchObject({ url: `${SITE_URL}/ar`, inLanguage: "ar" });
    expect(get("HowTo")).toMatchObject({ step: [{ name: "الخطوة 1" }, {}, {}] });
    expect(get("FAQPage")?.mainEntity).toHaveLength(AR_FAQS.length);
  });

  it("answers with the words that people search", () => {
    const questions = AR_FAQS.map(({ q }) => q);
    expect(questions).toContain("ما الفرق بين الباركود الثابت والباركود الديناميكي؟");
    expect(questions).toContain("هل الباركود هو نفسه رمز QR؟");
    const text = JSON.stringify(arabicHomeJsonLd());
    for (const word of ["الديناميكي", "المتغيّر", "الثابت", "كيو آر كود"]) {
      expect(text).toContain(word);
    }
  });

  it("makes no claim against other products", () => {
    const text = JSON.stringify([AR_DESCRIPTION, AR_STEPS, AR_COMPARISON, AR_FAQS]);
    expect(text).not.toMatch(/الأفضل|أفضل موقع|الأسرع|الأول|رقم 1/);
  });
});

describe("Arabic text of the sign-in", () => {
  it("corrects the texts and keeps the others", () => {
    expect(arabicClerkText.formFieldLabel__emailAddress).toBe("البريد الإلكتروني");
    expect(arabicClerkText.signIn?.start?.actionText).toBe(arSA.signIn?.start?.actionText);
    expect(arabicClerkText.signIn?.start?.title).toContain("{{applicationName}}");
  });

  it("does not change the package object", () => {
    expect(arSA.formFieldLabel__emailAddress).not.toBe("البريد الإلكتروني");
  });
});
