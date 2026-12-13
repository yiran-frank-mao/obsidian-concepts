// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { ConceptFormModal, type ConceptFormOptions, type ConceptFormResult } from "../src/modals";
import { notices } from "./obsidian-mock";

function openForm(options: ConceptFormOptions = {}, name = "Cartesian product") {
  const submitted: ConceptFormResult[] = [];
  const modal = new ConceptFormModal({} as never, name, async (result) => {
    submitted.push(result);
  }, options);
  modal.onOpen();
  const root = modal.contentEl;
  const settings = Array.from(root.querySelectorAll<HTMLElement>(".setting-item"));
  const byName = (label: string) => {
    const setting = settings.find((el) => el.firstElementChild?.textContent === label);
    if (!setting) throw new Error(`No setting named ${label}`);
    return setting;
  };
  const type = (label: string, value: string) => {
    const input = byName(label).querySelector<HTMLInputElement>("input")!;
    input.value = value;
    input.dispatchEvent(new Event("input"));
  };
  const toggle = byName("Use regular expressions").querySelector<HTMLInputElement>("input")!;
  return {
    submitted,
    byName,
    type,
    setRegex(on: boolean) {
      toggle.checked = on;
      toggle.dispatchEvent(new Event("change"));
    },
    toggle,
    results: () => root.querySelector<HTMLElement>(".concepts-regex-results")!,
    resultRows: () =>
      Array.from(root.querySelectorAll<HTMLElement>(".concepts-regex-result")).map((row) => ({
        alias: row.querySelector("code")?.textContent,
        status: row.className.replace("concepts-regex-result is-", ""),
        text: row.querySelector(".concepts-regex-status")?.textContent
      })),
    submit: () => root.querySelector<HTMLButtonElement>("button")!.click()
  };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("ConceptFormModal regular expression switch", () => {
  beforeEach(() => {
    notices.length = 0;
  });

  it("starts with regular expressions off and hides the test box", () => {
    const form = openForm();
    expect(form.toggle.checked).toBe(false);
    expect(form.byName("Test").style.display).toBe("none");
    expect(form.results().style.display).toBe("none");
  });

  it("reveals the test box when regular expressions are switched on", () => {
    const form = openForm();
    form.setRegex(true);
    expect(form.byName("Test").style.display).toBe("");
    expect(form.results().style.display).toBe("");
    expect(form.byName("Aliases").textContent).toContain("without surrounding slashes");
  });

  it("opens with the switch on for a concept that already uses regular expressions", () => {
    const form = openForm({ aliases: ["products?"], regexAliases: true, mode: "update" });
    expect(form.toggle.checked).toBe(true);
    expect(form.byName("Test").style.display).toBe("");
  });

  it("checks the example against every alias pattern as the user types", () => {
    const form = openForm();
    form.setRegex(true);
    form.type("Aliases", "products?, product, limit");
    form.type("Test", "products");
    expect(form.resultRows()).toEqual([
      { alias: "products?", status: "match", text: "Matches the whole example" },
      { alias: "product", status: "partial", text: "Matches part of the example: “product”" },
      { alias: "limit", status: "none", text: "No match" }
    ]);

    form.type("Test", "limit");
    expect(form.resultRows().map((row) => row.status)).toEqual(["none", "none", "match"]);
  });

  it("re-checks the example when the patterns change", () => {
    const form = openForm();
    form.setRegex(true);
    form.type("Test", "colours");
    form.type("Aliases", "colors");
    expect(form.resultRows()[0].status).toBe("none");
    form.type("Aliases", "colou?rs");
    expect(form.resultRows()[0].status).toBe("match");
  });

  it("follows case-sensitive linking when testing", () => {
    const form = openForm({ caseSensitive: true });
    form.setRegex(true);
    form.type("Aliases", "Product");
    form.type("Test", "product");
    expect(form.resultRows()[0].status).toBe("none");
  });

  it("flags an invalid pattern even before an example is typed", () => {
    const form = openForm();
    form.setRegex(true);
    form.type("Aliases", "products?, product(");
    expect(form.resultRows()).toEqual([
      expect.objectContaining({ alias: "product(", status: "invalid" })
    ]);
    expect(form.results().textContent).toContain("Type an example");
  });

  it("submits bare patterns and the regex choice", async () => {
    const form = openForm();
    form.setRegex(true);
    form.type("Aliases", "products?, sets{1,2}");
    form.submit();
    await flush();
    expect(form.submitted).toEqual([
      { name: "Cartesian product", aliases: ["products?", "sets{1,2}"], regexAliases: true }
    ]);
  });

  it("submits literal aliases when the switch is off", async () => {
    const form = openForm();
    form.type("Aliases", "Product, Set product");
    form.submit();
    await flush();
    expect(form.submitted).toEqual([
      { name: "Cartesian product", aliases: ["Product", "Set product"], regexAliases: false }
    ]);
  });

  it("refuses to save an invalid pattern", async () => {
    const form = openForm();
    form.setRegex(true);
    form.type("Aliases", "product(");
    form.submit();
    await flush();
    expect(form.submitted).toEqual([]);
    expect(notices).toContain("Fix the invalid regular expression before saving this concept.");
  });
});
