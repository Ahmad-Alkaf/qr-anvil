import { describe, expect, it } from "vitest";
import { getKeptChoices, isNewList } from "@/lib/bulk/list-change";

const LIST = "Table 1,https://example.com/1\nTable 2,https://example.com/2\nTable 3,https://example.com/3";

describe("isNewList", () => {
  it.each([
    ["a corrected letter", LIST.replace("example.com/2", "example.com/22")],
    ["a removed row", LIST.replace("Table 2,https://example.com/2\n", "")],
    ["one more row", `${LIST}\nTable 4,https://example.com/4`],
    ["a row above the others", `Name,Link\n${LIST}`],
    ["other line ends", LIST.replaceAll("\n", "\r\n")],
    ["rows in another sequence", LIST.split("\n").reverse().join("\n")],
    ["only one row that is left", "Table 3,https://example.com/3"],
  ])("is false for %s", (_, next) => {
    expect(isNewList(LIST, next)).toBe(false);
  });

  it.each([
    ["other rows", "Room 1,https://example.org/a\nRoom 2,https://example.org/b"],
    ["one other row", "Room 1,https://example.org/a"],
    ["an empty field", " \n"],
  ])("is true for %s", (_, next) => {
    expect(isNewList(LIST, next)).toBe(true);
    // The first text after an empty field has no choices.
    expect(isNewList(next, LIST)).toBe(true);
  });

  it("lets the user type a list with one row", () => {
    const row = "Table 1,https://example.com/1";
    for (let length = 1; length < row.length; length++) {
      expect(isNewList(row.slice(0, length), row.slice(0, length + 1))).toBe(false);
    }
    expect(isNewList(row, row.replace("Table 1", "Table 12"))).toBe(false);
    expect(isNewList(row, "Room 9;https://example.org")).toBe(true);
  });
});

describe("getKeptChoices", () => {
  const choices = { hasHeading: true, nameColumn: 1 };
  const list = "Asset,Tag\nPrinter,A-1\nScanner,A-2";

  it("removes the choice for the heading with its row", () => {
    expect(getKeptChoices(choices, list, "Printer,A-1\nScanner,A-2")).toEqual({ nameColumn: 1 });
    expect(getKeptChoices(choices, list, "\nScanner,A-2")).toEqual({ nameColumn: 1 });
  });

  it("keeps the choices after another edit", () => {
    for (const next of [list, `${list}\nCup,A-3`, "Asset,Number\nPrinter,A-1\nScanner,A-2", "Asset,Tag\nScanner,A-2"]) {
      expect(getKeptChoices(choices, list, next)).toEqual(choices);
    }
  });
});
