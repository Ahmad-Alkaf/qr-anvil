import { readFileSync } from "node:fs";
import path from "node:path";
import tailwindcss from "@tailwindcss/postcss";
import postcss from "postcss";
import { describe, expect, it } from "vitest";

async function compile(file: string) {
  const from = path.resolve(__dirname, "../src/app", file);
  const result = await postcss([tailwindcss()]).process(readFileSync(from, "utf8"), { from });
  return result.css;
}

// Classes that only the Arabic generator has: the selected tile, and the
// closed design panel on a phone.
const ARABIC_ONLY = [".has-checked\\:border-primary", ".max-lg\\:hidden"];
const SHARED = [".bg-primary", ".sticky"];

describe("stylesheets", () => {
  it("gives the Arabic pages their own classes and the shared ones", async () => {
    const css = await compile("ar/ar.css");
    for (const selector of [...ARABIC_ONLY, ...SHARED]) expect(css).toContain(selector);
    expect(css).toContain("--font-rubik");
  }, 30_000);

  it("keeps the Arabic classes and the Arabic font out of the English pages", async () => {
    const css = await compile("globals.css");
    for (const selector of SHARED) expect(css).toContain(selector);
    for (const selector of [...ARABIC_ONLY, "--font-rubik"]) expect(css).not.toContain(selector);
  }, 30_000);
});
