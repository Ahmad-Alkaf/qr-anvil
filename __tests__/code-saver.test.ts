import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CodeSaver, type CodeValues } from "@/lib/code-saver";

const OLD = { name: "Menu", destinationUrl: "https://example.com/old" };

describe("CodeSaver", () => {
  /** The values on the server. */
  let server: { name: string | null; destinationUrl: string };
  /** The bodies of the requests. */
  let sent: Partial<CodeValues>[];
  let answer: () => Response;

  beforeEach(() => {
    server = { ...OLD };
    sent = [];
    answer = () => Response.json(server);
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      const body: Partial<CodeValues> = JSON.parse(String(init.body));
      sent.push(body);
      server = { ...server, ...body };
      if (server.name === "") server.name = null;
      return answer();
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("does not write back an old value from a page that was open for a long time", async () => {
    const oldPage = new CodeSaver("a", OLD);
    await new CodeSaver("a", OLD).save({ ...OLD, name: "Winter menu" });
    const result = await oldPage.save({ ...OLD, destinationUrl: "https://example.com/new" });
    const now = { name: "Winter menu", destinationUrl: "https://example.com/new" };
    expect(server).toEqual(now);
    expect(result).toEqual({ isSaved: true, stored: now });
    // The page knows the new name now.
    await oldPage.save(now);
    expect(sent.at(-1)).toEqual({});
  });

  it("removes the name", async () => {
    const result = await new CodeSaver("a", OLD).save({ ...OLD, name: "" });
    expect(sent).toEqual([{ name: "" }]);
    expect(result).toEqual({ isSaved: true, stored: { ...OLD, name: "" } });
  });

  it.each([
    [500, () => new Response("<html>", { status: 500 })],
    [
      null,
      () => {
        throw new TypeError("Failed to fetch");
      },
    ],
  ])("sends a value again when its answer was lost: %s", async (status, lose) => {
    const saver = new CodeSaver("a", OLD);
    answer = lose;
    const changed = { ...OLD, destinationUrl: "https://example.com/new" };
    expect(await saver.save(changed)).toMatchObject({ isSaved: false, status });
    // The user takes the change back, and the server can have it.
    answer = () => Response.json(server);
    await saver.save(OLD);
    expect(sent.at(-1)).toEqual({ destinationUrl: OLD.destinationUrl });
    expect(server).toEqual(OLD);
  });

  it("gives the text of the API for a refused value", async () => {
    const details = {
      properties: { destinationUrl: { errors: ["Enter a full web address."] } },
    };
    answer = () => Response.json({ error: "Invalid input", details }, { status: 400 });
    expect(await new CodeSaver("a", OLD).save({ ...OLD, destinationUrl: "x" })).toEqual({
      isSaved: false,
      status: 400,
      detail: "Enter a full web address.",
    });
  });
});
