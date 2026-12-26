/**
 * Reads the simple HTML that a spreadsheet puts in the clipboard. Node.js has
 * no DOMParser. It has only the parts that `lib/bulk/html-links.ts` uses.
 */
class HtmlNode {
  readonly children: (HtmlNode | string)[] = [];

  constructor(
    readonly tag: string,
    private readonly attributes: Record<string, string> = {},
  ) {}

  get nodeName() {
    return this.tag.toUpperCase();
  }

  get childNodes(): object[] {
    return this.children.map((child) =>
      typeof child === "string" ? { nodeName: "#text", nodeValue: child, childNodes: [] } : child,
    );
  }

  get cells() {
    return this.children.filter((child) => child instanceof HtmlNode && /^t[dh]$/.test(child.tag));
  }

  get colSpan() {
    return Number(this.attributes.colspan ?? 1);
  }

  get rowSpan() {
    return Number(this.attributes.rowspan ?? 1);
  }

  getAttribute(name: string) {
    return this.attributes[name] ?? null;
  }

  /** Finds the elements with one of the names: "a, td". */
  querySelectorAll(tags: string): HtmlNode[] {
    return this.children.flatMap((child) =>
      child instanceof HtmlNode
        ? [...(tags.split(", ").includes(child.tag) ? [child] : []), ...child.querySelectorAll(tags)]
        : [],
    );
  }
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: "\u00a0", "#39": "'" };
const decode = (text: string) => text.replace(/&([\w#]+);/g, (all, name) => ENTITIES[name] ?? all);
const PART = /<!--[^]*?-->|<style[^]*?<\/style>|<(\/?)([a-z][\w:-]*)((?:"[^"]*"|'[^']*'|[^>])*)>|([^<]+)/gi;
const ATTRIBUTE = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
/** They have no end, or the end is not necessary for these tests. */
const EMPTY = /^(?:meta|link|col|br|img|input)$/;

export function parseHtml(html: string): Document {
  const root = new HtmlNode("#document");
  const open = [root];
  for (const [, end, name, attributes, text] of html.matchAll(PART)) {
    if (text) open.at(-1)!.children.push(decode(text));
    if (!name) continue;
    const tag = name.toLowerCase();
    if (end) {
      const index = open.findLastIndex((node) => node.tag === tag);
      if (index > 0) open.length = index;
      continue;
    }
    const values = [...attributes.matchAll(ATTRIBUTE)].map(([, key, a, b, c]) => [key.toLowerCase(), decode(a ?? b ?? c)]);
    const node = new HtmlNode(tag, Object.fromEntries(values));
    open.at(-1)!.children.push(node);
    if (!EMPTY.test(tag)) open.push(node);
  }
  return root as unknown as Document;
}
