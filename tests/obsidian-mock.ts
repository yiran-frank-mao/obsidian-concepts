// Minimal in-memory stand-in for the parts of the `obsidian` API that
// ConceptStore touches, so the real store logic can be exercised in tests.

export class TFile {
  path: string;
  constructor(path: string) {
    this.path = path;
  }
  get extension(): string {
    const dot = this.path.lastIndexOf(".");
    return dot >= 0 ? this.path.slice(dot + 1) : "";
  }
}

export class TFolder {
  path: string;
  constructor(path: string) {
    this.path = path;
  }
}

// UI stubs: only needed so modules that import them (e.g. settings.ts) load.
export class PluginSettingTab {
  containerEl = { empty(): void {} };
  constructor(_app?: unknown, _plugin?: unknown) {}
}

type Listener<T> = (value: T) => unknown;

export class TextComponent {
  inputEl = document.createElement("input");
  private listener: Listener<string> | undefined;

  constructor(parent: HTMLElement) {
    parent.appendChild(this.inputEl);
    this.inputEl.addEventListener("input", () => this.listener?.(this.inputEl.value));
  }
  getValue(): string { return this.inputEl.value; }
  setValue(value: string): this {
    this.inputEl.value = value;
    return this;
  }
  setPlaceholder(placeholder: string): this {
    this.inputEl.placeholder = placeholder;
    return this;
  }
  onChange(listener: Listener<string>): this {
    this.listener = listener;
    return this;
  }
}

export class ToggleComponent {
  toggleEl = document.createElement("input");
  private listener: Listener<boolean> | undefined;

  constructor(parent: HTMLElement) {
    this.toggleEl.type = "checkbox";
    parent.appendChild(this.toggleEl);
    this.toggleEl.addEventListener("change", () => this.listener?.(this.toggleEl.checked));
  }
  getValue(): boolean { return this.toggleEl.checked; }
  setValue(value: boolean): this {
    this.toggleEl.checked = value;
    return this;
  }
  onChange(listener: Listener<boolean>): this {
    this.listener = listener;
    return this;
  }
}

export class ButtonComponent {
  buttonEl = document.createElement("button");

  constructor(parent: HTMLElement) {
    parent.appendChild(this.buttonEl);
  }
  setButtonText(text: string): this {
    this.buttonEl.textContent = text;
    return this;
  }
  setCta(): this { return this; }
  onClick(listener: () => unknown): this {
    this.buttonEl.addEventListener("click", () => listener());
    return this;
  }
}

/**
 * Builds real elements when given a DOM container, as modals are, so form
 * behaviour can be driven through inputs. Other containers stay inert.
 */
export class Setting {
  settingEl: HTMLElement;
  nameEl: HTMLElement;
  descEl: HTMLElement;
  private readonly live: boolean;

  constructor(containerEl?: unknown) {
    this.live = typeof HTMLElement !== "undefined" && containerEl instanceof HTMLElement;
    const make = () => (this.live ? document.createElement("div") : ({ style: {} } as HTMLElement));
    this.settingEl = make();
    this.nameEl = make();
    this.descEl = make();
    if (this.live) {
      this.settingEl.className = "setting-item";
      this.settingEl.append(this.nameEl, this.descEl);
      (containerEl as HTMLElement).appendChild(this.settingEl);
    }
  }
  setName(name?: string): this {
    if (this.live) this.nameEl.textContent = name ?? "";
    return this;
  }
  setDesc(desc?: string): this {
    if (this.live) this.descEl.textContent = desc ?? "";
    return this;
  }
  addText(cb?: (component: TextComponent) => unknown): this {
    if (this.live) cb?.(new TextComponent(this.settingEl));
    return this;
  }
  addToggle(cb?: (component: ToggleComponent) => unknown): this {
    if (this.live) cb?.(new ToggleComponent(this.settingEl));
    return this;
  }
  addButton(cb?: (component: ButtonComponent) => unknown): this {
    if (this.live) cb?.(new ButtonComponent(this.settingEl));
    return this;
  }
  addDropdown(): this { return this; }
}

function createContentEl(): HTMLElement & { empty(): void } {
  if (typeof document === "undefined") return { empty(): void {} } as HTMLElement & { empty(): void };
  const el = document.createElement("div") as HTMLElement & { empty(): void };
  el.empty = () => el.replaceChildren();
  return el;
}

export class Modal {
  contentEl = createContentEl();
  opened = false;
  constructor(_app?: unknown) {}
  setTitle(_title: string): this { return this; }
  open(): void {
    this.opened = true;
    openedModals.push(this);
  }
  close(): void {
    this.opened = false;
  }
}

export class SuggestModal<T> extends Modal {
  constructor(app?: unknown) {
    super(app);
  }
  setPlaceholder(_text: string): void {}
}

/** Modals opened during a test, so a fallback path can be asserted. */
export const openedModals: Modal[] = [];

export class MenuItem {
  title: string | DocumentFragment = "";
  icon: string | null = null;
  isLabel = false;
  clickHandler: (() => void) | undefined;

  setTitle(title: string | DocumentFragment): this {
    this.title = title;
    return this;
  }
  setIcon(icon: string | null): this {
    this.icon = icon;
    return this;
  }
  setIsLabel(isLabel: boolean): this {
    this.isLabel = isLabel;
    return this;
  }
  onClick(handler: () => void): this {
    this.clickHandler = handler;
    return this;
  }
}

export interface MenuPositionDef {
  x: number;
  y: number;
}

/**
 * Records the items and placement the plugin asks for, and exposes a `dom`
 * element the way the real menu does so positioning can be asserted.
 */
export class Menu {
  items: MenuItem[] = [];
  shownAt: MenuPositionDef | undefined;
  dom = createMenuDom();

  constructor() {
    createdMenus.push(this);
  }

  addItem(cb: (item: MenuItem) => unknown): this {
    const item = new MenuItem();
    cb(item);
    this.items.push(item);
    return this;
  }
  addSeparator(): this { return this; }
  showAtPosition(position: MenuPositionDef): this {
    this.shownAt = position;
    return this;
  }
  hide(): this { return this; }
  close(): void {}
}

/** Menus constructed during a test, in creation order. */
export const createdMenus: Menu[] = [];

/** Height is fixed so tests can reason about above/below placement. */
export const MENU_DOM_HEIGHT = 180;

function createMenuDom(): HTMLElement {
  const dom = document.createElement("div");
  dom.getBoundingClientRect = () =>
    ({ height: MENU_DOM_HEIGHT }) as DOMRect;
  return dom;
}

export class Notice {
  constructor(message: string | DocumentFragment) {
    notices.push(typeof message === "string" ? message : (message.textContent ?? ""));
  }
}

/** Notice text raised during a test. */
export const notices: string[] = [];

export function setIcon(_el: HTMLElement, _icon: string): void {}

export interface Command {
  id: string;
  name: string;
}

export class Plugin {
  /** What the plugin managed to register, so load failures are visible. */
  commands: Command[] = [];
  settingTabs: unknown[] = [];
  postProcessors: unknown[] = [];
  registeredEvents: unknown[] = [];
  data: unknown = {};

  constructor(public app: unknown, public manifest: unknown) {}

  addCommand(command: Command): Command {
    this.commands.push(command);
    return command;
  }
  addSettingTab(tab: unknown): void {
    this.settingTabs.push(tab);
  }
  registerEvent(ref: unknown): void {
    this.registeredEvents.push(ref);
  }
  registerMarkdownPostProcessor(processor: unknown): unknown {
    this.postProcessors.push(processor);
    return processor;
  }
  async loadData(): Promise<unknown> {
    return this.data;
  }
  async saveData(data: unknown): Promise<void> {
    this.data = data;
  }
}

export function normalizePath(path: string): string {
  return path.replace(/\\/g, "/").replace(/\/+/g, "/").replace(/^\/|\/$/g, "");
}

export function parseYaml(text: string): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    const arrayHeader = line.match(/^(\w+):\s*$/);
    if (arrayHeader) {
      const items: string[] = [];
      while (i + 1 < lines.length && /^\s*-\s+/.test(lines[i + 1])) {
        items.push(parseScalar(lines[++i].replace(/^\s*-\s+/, "")) as string);
      }
      result[arrayHeader[1]] = items;
      continue;
    }
    const scalar = line.match(/^(\w+):\s*(.*)$/);
    if (scalar) result[scalar[1]] = parseScalar(scalar[2]);
  }
  return result;
}

export function stringifyYaml(data: Record<string, unknown>): string {
  const lines: string[] = [];
  for (const [key, value] of Object.entries(data)) {
    if (Array.isArray(value)) {
      lines.push(`${key}:`);
      for (const item of value) lines.push(`  - ${quote(String(item))}`);
    } else if (typeof value === "boolean") {
      lines.push(`${key}: ${value}`);
    } else {
      lines.push(`${key}: ${quote(String(value))}`);
    }
  }
  return lines.join("\n") + "\n";
}

function parseScalar(raw: string): unknown {
  const value = raw.trim();
  if (value === "true") return true;
  if (value === "false") return false;
  if (value.startsWith('"') && value.endsWith('"')) {
    return value.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, "\\");
  }
  return value;
}

function quote(value: string): string {
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}
