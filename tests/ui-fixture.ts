import type { TestContext } from 'node:test';
import { stubGlobal } from './test-globals';

// Small DOM fixture for exercising real controller callbacks and shadow remounts.
export class TestElement {
  id = '';
  className = '';
  private properties = new Map<string, string>();
  style = {
    display: '',
    opacity: '',
    setProperty: (name: string, value: string) => { this.properties.set(name, value); },
    getPropertyValue: (name: string) => this.properties.get(name) ?? '',
    removeProperty: (name: string) => {
      if (name === 'display') this.style.display = '';
      this.properties.delete(name);
    },
  };
  attrs = new Map<string, string>();
  children: TestElement[] = [];
  parentElement?: TestElement;
  shadowRoot?: TestElement;
  isConnected = true;
  scrolls = 0;
  inert = false;
  checked = false;
  disabled = false;
  value = '';
  files: File[] = [];
  listeners = new Map<string, Array<(event: unknown) => unknown>>();
  classList = {
    contains: (name: string) => this.className.split(' ').includes(name),
    add: (name: string) => {
      if (!this.classList.contains(name)) this.className += ' ' + name;
    },
    remove: (name: string) => {
      this.className = this.className.split(' ').filter(c => c !== name).join(' ');
    },
    toggle: (name: string, force = !this.classList.contains(name)): boolean => {
      if (force) this.classList.add(name);
      else this.classList.remove(name);
      return force;
    },
  };

  constructor(public tag: string, private text = '') {}
  get textContent(): string { return this.text + this.children.map(c => c.textContent).join(''); }
  set textContent(value: string) { this.children = []; this.text = value; }
  setAttribute(key: string, value: string) {
    if (key === 'class') this.className = value;
    if (key === 'id') this.id = value;
    this.attrs.set(key, value);
  }
  getAttribute(key: string) { return this.attrs.get(key) ?? null; }
  removeAttribute(key: string) { this.attrs.delete(key); }
  attachShadow() { return this.shadowRoot = new TestElement('shadow'); }
  appendChild(el: TestElement) { this.children.push(el); el.parentElement = this; }
  append(...els: TestElement[]) { els.forEach(el => this.appendChild(el)); }
  remove() {
    if (!this.parentElement) return;
    const idx = this.parentElement.children.indexOf(this);
    if (idx !== -1) this.parentElement.children.splice(idx, 1);
    this.parentElement = undefined;
  }
  matches(selector: string): boolean {
    return selector.split(',').some(part => {
      const key = part.trim();
      return key === this.tag || (key.startsWith('.') && this.className.split(' ').includes(key.slice(1)));
    });
  }
  contains(node: TestElement): boolean {
    return node === this || this.children.some(child => child.contains(node));
  }
  closest(selector: string): TestElement | null {
    return this.matches(selector) ? this : this.parentElement?.closest(selector) ?? null;
  }
  querySelectorAll(selector: string): TestElement[] {
    return this.children.flatMap(c => [
      ...(c.matches(selector) ? [c] : []), ...c.querySelectorAll(selector),
    ]);
  }
  querySelector(selector: string) { return this.querySelectorAll(selector)[0]; }
  addEventListener(name: string, cb: (event: unknown) => unknown) {
    const listeners = this.listeners.get(name) ?? [];
    listeners.push(cb);
    this.listeners.set(name, listeners);
  }
  removeEventListener(name: string, cb: (event: unknown) => unknown) {
    const listeners = this.listeners.get(name);
    if (!listeners) return;
    const next = listeners.filter((fn) => fn !== cb);
    if (next.length > 0) this.listeners.set(name, next);
    else this.listeners.delete(name);
  }
  click() { return this.fire(); }
  fire(name = 'click', details = {}) {
    const event = { target: this, currentTarget: this, stopPropagation() {}, ...details };
    const callbacks = this.listeners.get(name);
    if (!callbacks) throw new Error(`No ${name} listener on ${this.tag}`);
    let result: unknown;
    for (const callback of callbacks) result = callback(event);
    return result;
  }
  getBoundingClientRect() { return { top: 20, left: 0, width: 0 }; }
  scrollIntoView() { this.scrolls++; }
}

export function setup(t: TestContext) {
  const timers = new Map<number, () => void>();
  const body = new TestElement('body');
  const doc = Object.assign(new TestElement('document'), {
    body,
    hidden: false,
    head: new TestElement('head'),
    documentElement: new TestElement('html'),
    createElement: (tag: string) => new TestElement(tag),
    createTextNode: (text: string) => new TestElement('#text', text),
    getElementById: (id: string) => [...body.children, ...doc.head.children].find(c => c.id === id),
  });
  doc.append(body);
  stubGlobal(t, 'document', doc);
  const win = Object.assign(new TestElement('window'), {
    innerWidth: 1000,
    location: { href: '', pathname: '' },
    setTimeout(cb: () => void, ms: number) { timers.set(ms, cb); return ms; },
    clearTimeout(id: number) { timers.delete(id); },
  });
  stubGlobal(t, 'window', win);
  stubGlobal(t, 'Node', TestElement);
  stubGlobal(t, 'MutationObserver', class { observe() {} disconnect() {} });
  return { body, timers, doc, win, shadow: (id: string) => doc.getElementById(id)!.shadowRoot! };
}
