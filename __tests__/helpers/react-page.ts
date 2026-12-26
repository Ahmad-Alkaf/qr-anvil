import { act, type ReactElement } from "react";
import { vi } from "vitest";
import { memoryStorage } from "./memory-storage";

type Props = Record<string, unknown> & { children?: unknown };

/** The parts of a DOM node that React uses to build a page. */
class FakeNode {
  parentNode: FakeNode | null = null;
  childNodes: FakeNode[] = [];
  readonly attributes = new Map<string, string>();
  readonly style = { setProperty() {} };
  readonly namespaceURI = "http://www.w3.org/1999/xhtml";
  value = "";
  checked = false;
  scrollIntoView = vi.fn();

  constructor(
    readonly nodeType: number,
    readonly nodeName: string,
    public nodeValue = "",
  ) {}

  get tagName() {
    return this.nodeName;
  }

  get ownerDocument() {
    return globalThis.document;
  }

  /** The options of a select field. */
  get options() {
    return this.all.filter((node) => node.nodeName === "OPTION");
  }

  get firstChild() {
    return this.childNodes[0] ?? null;
  }

  get lastChild() {
    return this.childNodes.at(-1) ?? null;
  }

  get nextSibling(): FakeNode | null {
    const siblings = this.parentNode?.childNodes ?? [];
    return siblings[siblings.indexOf(this) + 1] ?? null;
  }

  get textContent(): string {
    return this.nodeType === 3
      ? this.nodeValue
      : this.childNodes.map((node) => node.textContent).join("");
  }

  set textContent(text: string) {
    this.childNodes = [];
    if (text) this.appendChild(new FakeNode(3, "#text", text));
  }

  appendChild(node: FakeNode) {
    return this.insertBefore(node, null);
  }

  insertBefore(node: FakeNode, next: FakeNode | null) {
    node.parentNode?.removeChild(node);
    const index = next ? this.childNodes.indexOf(next) : this.childNodes.length;
    this.childNodes.splice(index, 0, node);
    node.parentNode = this;
    return node;
  }

  removeChild(node: FakeNode) {
    this.childNodes.splice(this.childNodes.indexOf(node), 1);
    node.parentNode = null;
    return node;
  }

  setAttribute(name: string, value: string) {
    this.attributes.set(name, String(value));
  }

  setAttributeNS(_: string, name: string, value: string) {
    this.setAttribute(name, value);
  }

  removeAttribute(name: string) {
    this.attributes.delete(name);
  }

  getAttribute(name: string) {
    return this.attributes.get(name) ?? null;
  }

  hasAttribute(name: string) {
    return this.attributes.has(name);
  }

  addEventListener() {}
  removeEventListener() {}
  focus() {
    (globalThis.document as { activeElement: unknown }).activeElement = this;
  }
  click() {}
  setSelectionRange() {}

  /** What the component gave to this element. */
  get props(): Props {
    const key = Object.keys(this).find((name) => name.startsWith("__reactProps$"));
    return (this as unknown as Record<string, Props>)[key!];
  }

  get all(): FakeNode[] {
    return this.childNodes.flatMap((node) => [node, ...node.all]);
  }
}

export interface FakePage {
  text: () => string;
  /** The element with this text and tag, or an error that shows the page. */
  find: (tagName: string, text: string | RegExp) => FakeNode;
  all: (tagName: string, text: string | RegExp) => FakeNode[];
  has: (text: string) => boolean;
  byId: (id: string) => FakeNode;
  /** The form fields with these properties. */
  fields: (props: Props) => FakeNode[];
  /** Calls a handler of the element, as the browser does after an event. */
  fire: (node: FakeNode, handler: string, event?: object) => Promise<void>;
  /** Waits until the page did its work. */
  settle: () => Promise<void>;
  /** The browser hides the page, for example on the way to the sign-in. */
  leave: () => Promise<void>;
  render: () => Promise<void>;
  storage: ReturnType<typeof memoryStorage>;
}

const open = new Set<() => Promise<void>>();

/** Closes the pages of a test, before it removes `window`. The timers of an open
 * page need it. */
export async function closePages() {
  for (const close of open) await close();
  open.clear();
}

/**
 * Shows a component with the real React, on a page that has only the parts
 * that React needs. Use it for the work of a component, not for its look.
 */
export async function openPage(
  getElement: () => ReactElement,
  storage = memoryStorage(),
): Promise<FakePage> {
  const listeners = new Map<string, Set<() => void>>();
  const target = {
    addEventListener(type: string, listener: () => void) {
      listeners.set(type, (listeners.get(type) ?? new Set()).add(listener));
    },
    removeEventListener(type: string, listener: () => void) {
      listeners.get(type)?.delete(listener);
    },
  };
  const container = new FakeNode(1, "DIV");
  const getById = (id: string) => container.all.find((node) => node.getAttribute("id") === id);
  const document = {
    ...target,
    nodeType: 9,
    nodeName: "#document",
    visibilityState: "visible",
    activeElement: null,
    createElement: (name: string) => new FakeNode(1, name.toUpperCase()),
    createElementNS: (_: string, name: string) => new FakeNode(1, name),
    createTextNode: (text: string) => new FakeNode(3, "#text", text),
    getElementById: (id: string) => getById(id) ?? null,
  };
  const window = {
    ...target,
    document,
    sessionStorage: storage,
    location: { hash: "", href: "https://qr-anvil.com/bulk-qr-code-generator" },
    HTMLIFrameElement: class {},
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    requestAnimationFrame: (run: () => void) => setTimeout(run),
    cancelAnimationFrame: (timer: NodeJS.Timeout) => clearTimeout(timer),
  };
  Object.assign(document, { defaultView: window });
  vi.stubGlobal("window", window);
  vi.stubGlobal("document", document);
  vi.stubGlobal("sessionStorage", storage);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

  const { createRoot } = await import("react-dom/client");
  const root = createRoot(container as unknown as HTMLElement);
  open.add(() => act(async () => root.unmount()));
  const settle = () =>
    act(async () => {
      for (let round = 0; round < 5; round++) await new Promise((done) => setTimeout(done, 1));
    });
  const render = async () => {
    await act(async () => root.render(getElement()));
    await settle();
  };
  await render();

  const text = () => container.textContent;
  const all: FakePage["all"] = (tagName, part) =>
    container.all.filter(
      (node) =>
        node.nodeName.toLowerCase() === tagName &&
        (typeof part === "string" ? node.textContent.includes(part) : part.test(node.textContent)),
    );
  return {
    text,
    all,
    has: (part) => text().includes(part),
    find(tagName, part) {
      const found = all(tagName, part);
      // The last one is the innermost one.
      if (found.length === 0) throw new Error(`No <${tagName}> with ${part} in: ${text()}`);
      return found.at(-1)!;
    },
    fields: (props) =>
      container.all.filter(
        (node) =>
          ["INPUT", "SELECT", "TEXTAREA"].includes(node.nodeName) &&
          Object.entries(props).every(([name, value]) => node.props[name] === value),
      ),
    byId(id) {
      const node = getById(id);
      if (!node) throw new Error(`No element ${id}`);
      return node;
    },
    async fire(node, handler, event = {}) {
      const { disabled, [handler]: run } = node.props;
      // A browser gives no event for a disabled button.
      if (disabled) return;
      await act(async () => (run as (event: object) => void)({ preventDefault() {}, currentTarget: node, target: node, ...event }));
      await settle();
    },
    settle,
    async leave() {
      await act(async () => listeners.get("pagehide")?.forEach((listener) => listener()));
    },
    render,
    storage,
  };
}
