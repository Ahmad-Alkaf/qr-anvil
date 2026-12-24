import sharp from "sharp";

/**
 * The few DOM functions that qr-code-styling and `renderQRBlob` use to make an
 * SVG, so a test in Node.js can render the real file and decode it. No canvas:
 * a PNG file and a PDF file with a picture need a browser.
 */
class FakeElement {
  readonly childNodes: FakeElement[] = [];
  readonly attributes = new Map<string, string>();
  /** `applySmoothLogoSize` then uses the width and the height. */
  readonly viewBox = { baseVal: { width: 0, height: 0 } };

  constructor(readonly tagName: string) {}

  get children() {
    return this.childNodes;
  }

  get id() {
    return this.getAttribute("id") ?? "";
  }

  setAttribute(name: string, value: string) {
    this.attributes.set(name, String(value));
  }

  getAttribute(name: string) {
    return this.attributes.get(name) ?? null;
  }

  appendChild(child: FakeElement) {
    this.childNodes.push(child);
    return child;
  }

  /** Knows "name", 'name[attribute^="start"]', and 'name[attribute*="part"]'. */
  querySelector(selector: string): FakeElement | null {
    const [, tagName, attribute, , text] =
      /^(\w+)(?:\[([\w-]+)([\^*])="(.+)"\])?$/.exec(selector) ?? [];
    if (!tagName) throw new Error(`Unknown selector: ${selector}`);
    for (const child of this.childNodes) {
      const isFound =
        child.tagName === tagName &&
        (!attribute || (child.getAttribute(attribute) ?? "").includes(text));
      const found = isFound ? child : child.querySelector(selector);
      if (found) return found;
    }
    return null;
  }
}

/** Reads the size of a data: URL picture, as qr-code-styling needs it. */
class FakeImage {
  onload = () => {};
  width = 0;
  height = 0;

  set src(url: string) {
    void sharp(Buffer.from(url.split(",")[1], "base64"))
      .metadata()
      .then(({ width, height }) => {
        this.width = width;
        this.height = height;
        this.onload();
      });
  }
}

function escapeAttribute(value: string) {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

function serialize(element: FakeElement, isRoot = true): string {
  const attributes = [...element.attributes]
    .map(([name, value]) => ` ${name}="${escapeAttribute(value)}"`)
    .join("");
  const namespace = isRoot ? ' xmlns="http://www.w3.org/2000/svg"' : "";
  const children = element.childNodes.map((child) => serialize(child, false));
  return `<${element.tagName}${namespace}${attributes}>${children.join("")}</${element.tagName}>`;
}

const document = {
  createElement: (tagName: string) => new FakeElement(tagName),
  createElementNS: (_namespace: string, tagName: string) =>
    new FakeElement(tagName),
};

class FakeXMLSerializer {
  serializeToString(element: FakeElement) {
    return serialize(element);
  }
}

/** Give these to `vi.stubGlobal`. */
export const svgDomGlobals = {
  document,
  XMLSerializer: FakeXMLSerializer,
  window: { document, XMLSerializer: FakeXMLSerializer, Image: FakeImage },
};
