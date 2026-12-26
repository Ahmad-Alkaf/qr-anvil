import { describe, expect, it, vi } from "vitest";
import { AR_BULK_CONTENT, EN_BULK_CONTENT } from "@/lib/bulk/page-content";
import { AR_BULK_METADATA, bulkJsonLd, EN_BULK_METADATA } from "@/lib/bulk/seo";
import { MAX_ROWS, readList } from "@/lib/bulk/list";
import { SHEETS } from "@/lib/bulk/sheet";
import { AR_TEXT, countAr } from "@/lib/bulk/text-ar";
import { EN_TEXT } from "@/lib/bulk/text-en";
import { SITE_URL, TRACKED_CODES_PER_HOUR } from "@/lib/constants";
import { getEnglishPath } from "@/lib/ar/paths";

vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({}) }));

describe("the pages for a list", () => {
  it("name each other as the same page in another language", () => {
    const languages = {
      ar: `${SITE_URL}/ar/bulk-qr-code-generator`,
      en: `${SITE_URL}/bulk-qr-code-generator`,
      "x-default": `${SITE_URL}/bulk-qr-code-generator`,
    };
    expect(EN_BULK_METADATA.alternates).toEqual({ canonical: "/bulk-qr-code-generator", languages });
    expect(AR_BULK_METADATA.alternates).toEqual({ canonical: "/ar/bulk-qr-code-generator", languages });
    expect(getEnglishPath("/ar/bulk-qr-code-generator")).toBe("/bulk-qr-code-generator");
    expect(EN_BULK_METADATA.openGraph).toMatchObject({ url: languages.en, locale: "en_US" });
    expect(AR_BULK_METADATA.openGraph).toMatchObject({ url: languages.ar, locale: "ar_SA" });
  });

  it("have texts that fit in a search result", () => {
    for (const { title, description } of [EN_BULK_CONTENT, AR_BULK_CONTENT]) {
      expect(title.length).toBeLessThanOrEqual(60);
      expect(description.length).toBeLessThanOrEqual(165);
    }
  });

  it("have structured data with the questions of the page", () => {
    for (const [language, { faqs }] of [["en", EN_BULK_CONTENT], ["ar", AR_BULK_CONTENT]] as const) {
      const { "@graph": nodes } = bulkJsonLd(language) as { "@graph": Record<string, unknown>[] };
      expect(nodes.map((node) => node["@type"])).toEqual([
        "WebPage",
        "WebApplication",
        "BreadcrumbList",
        "HowTo",
        "FAQPage",
      ]);
      expect(nodes[0]).toMatchObject({ inLanguage: language });
      expect(nodes[4].mainEntity).toHaveLength(faqs.length);
    }
  });

  it("tell the real limits", () => {
    for (const text of [EN_BULK_CONTENT, AR_BULK_CONTENT]) {
      expect(JSON.stringify(text.faqs)).toContain(String(MAX_ROWS));
    }
    for (const { editable } of [EN_TEXT, AR_TEXT]) {
      expect(editable.limit).toContain(String(TRACKED_CODES_PER_HOUR));
    }
  });
});

describe("the text of the tool", () => {
  it("has an example and a placeholder that the page can read", () => {
    for (const { list } of [EN_TEXT, AR_TEXT]) {
      const example = readList(list.exampleRows);
      expect(example.rows).toHaveLength(12);
      expect(example.wrongRows).toEqual([]);
      expect(example.rows.every(({ name, isLink }) => name && isLink)).toBe(true);
      const placeholder = readList(list.placeholder);
      expect(placeholder.rows.map(({ isLink }) => isLink)).toEqual([true, true, true]);
    }
  });

  it("uses the correct Arabic form of a number", () => {
    const forms = ["واحد", "اثنان", "few", "many", "other"] as const;
    expect([1, 2, 3, 10, 11, 99, 100, 101, 103].map((value) => countAr(value, forms))).toEqual([
      "واحد",
      "اثنان",
      "3 few",
      "10 few",
      "11 many",
      "99 many",
      "100 other",
      "101 other",
      "103 few",
    ]);
  });

  it("tells what the codes have in them", () => {
    const get = ({ report }: typeof EN_TEXT, links: number, texts: number, others: number) =>
      report.codes({ links, texts, others });
    expect(get(EN_TEXT, 24, 0, 0)).toBe("24 links are ready");
    expect(get(EN_TEXT, 1, 0, 0)).toBe("1 link is ready");
    expect(get(EN_TEXT, 22, 2, 0)).toBe("22 links and 2 texts are ready");
    expect(get(EN_TEXT, 1, 1, 1)).toBe("1 link, 1 text, and 1 other code are ready");
    expect(get(EN_TEXT, 0, 0, 3)).toBe("3 codes are ready");
    expect(get(AR_TEXT, 24, 0, 0)).toBe("جاهز: 24 رابطًا");
    expect(get(AR_TEXT, 22, 2, 0)).toBe("جاهز: 22 رابطًا ونصان");
    expect(get(AR_TEXT, 3, 1, 2)).toBe("جاهز: 3 روابط ونص واحد وباركودان آخران");
    expect(get(AR_TEXT, 0, 0, 3)).toBe("جاهز: 3 باركودات");
  });

  it("names no brand of sticker sheets", () => {
    const texts = [EN_BULK_CONTENT, AR_BULK_CONTENT, bulkJsonLd("en"), bulkJsonLd("ar"), EN_BULK_METADATA, AR_BULK_METADATA];
    const names = [EN_TEXT, AR_TEXT].flatMap(({ sheet }) => [
      sheet.stickerHelp,
      ...SHEETS.map((option) => sheet.layoutOption(option, option.columns * option.rows)),
    ]);
    expect(JSON.stringify([texts, names])).not.toMatch(/avery|\bL7\d{3}\b|\b516\d\b/i);
  });

  it("gives each sheet its own name", () => {
    for (const { sheet } of [EN_TEXT, AR_TEXT]) {
      for (const paper of ["a4", "letter"]) {
        const names = SHEETS.filter((option) => option.paper === paper).map((option) =>
          sheet.layoutOption(option, option.columns * option.rows),
        );
        expect(new Set(names).size).toBe(names.length);
      }
    }
    const getName = (text: typeof EN_TEXT, id: string, count: number) =>
      text.sheet.layoutOption(SHEETS.find((option) => option.id === id)!, count);
    expect(getName(EN_TEXT, "letter-stickers-30", 30)).toBe("30 labels, 2.63 × 1 in");
    expect(getName(EN_TEXT, "a4-stickers-21", 21)).toBe("21 labels, 63.5 × 38.1 mm");
    expect(getName(AR_TEXT, "a4-stickers-21", 21)).toBe("21 ملصقًا، 63.5 × 38.1 مم");
  });
});
