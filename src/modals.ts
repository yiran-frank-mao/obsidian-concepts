import { App, Modal, Notice, Setting, SuggestModal } from "obsidian";
import { splitAliases, testRegexAliases, type AliasTestOutcome } from "./aliases";
import type { Concept } from "./types";

export interface ConceptFormResult {
  name: string;
  aliases: string[];
  regexAliases: boolean;
}

export interface ConceptFormOptions {
  aliases?: string[];
  regexAliases?: boolean;
  caseSensitive?: boolean;
  mode?: "add" | "update";
}

const LITERAL_ALIASES_DESC =
  "Comma-separated alternative names, such as “Topology, Topological spaces”.";
const REGEX_ALIASES_DESC =
  "Comma-separated JavaScript regular expressions without surrounding slashes, such as “products?, (co)?limits?”. Write \\, for a literal comma.";

export class ConceptFormModal extends Modal {
  private name: string;
  private aliases: string;
  private regex: boolean;
  private example = "";
  private aliasesSetting: Setting | undefined;
  private testSetting: Setting | undefined;
  private resultsEl: HTMLElement | undefined;

  constructor(
    app: App,
    initialName: string,
    private readonly onSubmit: (result: ConceptFormResult) => Promise<void>,
    private readonly options: ConceptFormOptions = {}
  ) {
    super(app);
    this.name = initialName;
    this.aliases = options.aliases?.join(", ") ?? "";
    this.regex = options.regexAliases ?? false;
  }

  onOpen(): void {
    const updating = this.options.mode === "update";
    this.setTitle(updating ? "Update concept" : "Add concept");
    new Setting(this.contentEl)
      .setName("Name")
      .setDesc("The canonical name of this concept.")
      .addText((text) => {
        text.setValue(this.name).onChange((value) => (this.name = value));
        window.setTimeout(() => text.inputEl.select(), 0);
      });
    this.aliasesSetting = new Setting(this.contentEl)
      .setName("Aliases")
      .addText((text) => {
        text.setPlaceholder("Alias one, Alias two")
          .setValue(this.aliases)
          .onChange((value) => {
            this.aliases = value;
            this.renderTestResults();
          });
      });
    new Setting(this.contentEl)
      .setName("Use regular expressions")
      .setDesc("Treat each alias as a regular expression, so one alias can cover plurals and phrasings.")
      .addToggle((toggle) =>
        toggle.setValue(this.regex).onChange((value) => {
          this.regex = value;
          this.refreshRegexControls();
        })
      );
    this.testSetting = new Setting(this.contentEl)
      .setName("Test")
      .setDesc("Type an example to check it against each alias pattern.")
      .addText((text) => {
        text.setPlaceholder("Example text")
          .setValue(this.example)
          .onChange((value) => {
            this.example = value;
            this.renderTestResults();
          });
      });
    this.resultsEl = this.contentEl.appendChild(document.createElement("div"));
    this.resultsEl.className = "concepts-regex-results";
    new Setting(this.contentEl)
      .addButton((button) =>
        button
          .setButtonText(updating ? "Update concept" : "Add concept")
          .setCta()
          .onClick(() => void this.submit())
      );
    this.refreshRegexControls();
  }

  onClose(): void {
    this.contentEl.empty();
  }

  private refreshRegexControls(): void {
    this.aliasesSetting?.setDesc(this.regex ? REGEX_ALIASES_DESC : LITERAL_ALIASES_DESC);
    const display = this.regex ? "" : "none";
    if (this.testSetting) this.testSetting.settingEl.style.display = display;
    if (this.resultsEl) this.resultsEl.style.display = display;
    this.renderTestResults();
  }

  private outcomes(): AliasTestOutcome[] {
    return testRegexAliases(
      splitAliases(this.aliases, true),
      this.example,
      this.options.caseSensitive ?? false
    );
  }

  private renderTestResults(): void {
    const container = this.resultsEl;
    if (!container || !this.regex) return;
    container.replaceChildren();

    const outcomes = this.outcomes();
    if (outcomes.length === 0) {
      appendText(container, "div", "concepts-regex-hint", "Add an alias pattern to test it.");
      return;
    }
    for (const outcome of outcomes) {
      if (!this.example && outcome.status !== "invalid") continue;
      const row = appendText(container, "div", `concepts-regex-result is-${outcome.status}`, "");
      appendText(row, "code", "", outcome.alias);
      appendText(row, "span", "concepts-regex-status", describeOutcome(outcome));
    }
    if (!this.example) {
      appendText(container, "div", "concepts-regex-hint", "Type an example to test your patterns.");
    }
  }

  private async submit(): Promise<void> {
    const name = this.name.trim();
    if (!name) return;
    if (this.regex && this.outcomes().some((outcome) => outcome.status === "invalid")) {
      new Notice("Fix the invalid regular expression before saving this concept.");
      return;
    }
    this.close();
    await this.onSubmit({
      name,
      aliases: splitAliases(this.aliases, this.regex),
      regexAliases: this.regex
    });
  }
}

function describeOutcome(outcome: AliasTestOutcome): string {
  switch (outcome.status) {
    case "match":
      return "Matches the whole example";
    case "partial":
      return `Matches part of the example: ${outcome.matched.map((text) => `“${text}”`).join(", ")}`;
    case "none":
      return "No match";
    case "invalid":
      return `Invalid pattern: ${outcome.error}`;
  }
}

function appendText(
  parent: HTMLElement,
  tag: "div" | "span" | "code",
  cls: string,
  text: string
): HTMLElement {
  const el = parent.appendChild(document.createElement(tag));
  if (cls) el.className = cls;
  if (text) el.textContent = text;
  return el;
}

export class ConceptChooserModal extends SuggestModal<Concept> {
  constructor(
    app: App,
    private readonly concepts: Concept[],
    private readonly onChoose: (concept: Concept) => void,
    title = "Search concepts"
  ) {
    super(app);
    this.setTitle(title);
    this.setPlaceholder("Search concepts");
  }

  getSuggestions(query: string): Concept[] {
    const normalized = query.toLocaleLowerCase();
    return this.concepts.filter((concept) =>
      [concept.name, ...concept.aliases].some((term) =>
        term.toLocaleLowerCase().includes(normalized)
      )
    );
  }

  renderSuggestion(concept: Concept, el: HTMLElement): void {
    el.createEl("div", { text: concept.name });
    el.createEl("small", {
      text: `${concept.aliases.join(", ") || "No aliases"} · ${concept.sourcePath}`
    });
  }

  onChooseSuggestion(concept: Concept): void {
    this.onChoose(concept);
  }
}
