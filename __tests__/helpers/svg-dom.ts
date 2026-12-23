/**
 * The few DOM functions that qr-code-styling and `renderQRBlob` use to make an
 * SVG, so a test in Node.js can render the real file and decode it. No canvas:
 * PNG and PDF files need a browser.
 */
class FakeElement {
  readonly childNodes: FakeElement[] = [];
  readonly attributes = new Map<string, string>();

  constructor(readonly tagName: string) {}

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

  querySelector(tagName: string): FakeElement | null {
    for (const child of this.childNodes) {
      const found =
        child.tagName === tagName ? child : child.querySelector(tagName);
      if (found) return found;
    }
    return null;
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
  window: { document, XMLSerializer: FakeXMLSerializer },
};
