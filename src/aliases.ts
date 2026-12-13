export interface AliasSpan {
  start: number;
  end: number;
}

export interface CompiledAlias {
  readonly alias: string;
  readonly isRegex: boolean;
  /**
   * Literal aliases must sit between word boundaries to match, while a regex
   * alias is expected to express its own boundaries.
   */
  readonly requiresWordBoundaries: boolean;
  matchesWhole(text: string): boolean;
  findSpans(line: string): AliasSpan[];
}

export type AliasTestOutcome =
  | { alias: string; status: "match" }
  | { alias: string; status: "partial"; matched: string[] }
  | { alias: string; status: "none" }
  | { alias: string; status: "invalid"; error: string };

const LEGACY_REGEX_ALIAS = /^\/(.+)\/([A-Za-z]*)$/s;

const cache = new Map<string, CompiledAlias | undefined>();

/**
 * With `regex` set, the alias is the source of a JavaScript regular
 * expression, the flavour that regex101 calls “JavaScript”, written without
 * surrounding slashes. Otherwise it is matched literally, except that a
 * legacy `/pattern/flags` alias is still read as a regular expression so
 * records written before the switch existed keep linking. An unparsable
 * pattern compiles to `undefined` so one bad alias cannot break linking for
 * the rest of the vault.
 */
export function compileAlias(
  alias: string,
  caseSensitive: boolean,
  regex = false
): CompiledAlias | undefined {
  const key = `${caseSensitive ? "cs" : "ci"}:${regex ? "re" : "lit"}:${alias}`;
  if (!cache.has(key)) cache.set(key, buildAlias(alias, caseSensitive, regex));
  return cache.get(key);
}

export function isRegexAlias(alias: string): boolean {
  return LEGACY_REGEX_ALIAS.test(alias.trim());
}

/**
 * Splits the comma-separated alias field. In regex mode a comma inside
 * brackets, braces or parentheses, or escaped as `\,`, belongs to the pattern,
 * so `colou?rs{1,2}` and `[a,b]` stay whole.
 */
export function splitAliases(input: string, regex: boolean): string[] {
  if (!regex) return input.split(",").map((alias) => alias.trim()).filter(Boolean);

  const aliases: string[] = [];
  let current = "";
  let depth = 0;
  let inClass = false;
  for (let index = 0; index < input.length; index++) {
    const char = input[index];
    if (char === "\\" && index + 1 < input.length) {
      current += char + input[++index];
      continue;
    }
    if (inClass) {
      if (char === "]") inClass = false;
    } else if (char === "[") {
      inClass = true;
    } else if (char === "(" || char === "{") {
      depth++;
    } else if ((char === ")" || char === "}") && depth > 0) {
      depth--;
    } else if (char === "," && depth === 0) {
      aliases.push(current);
      current = "";
      continue;
    }
    current += char;
  }
  aliases.push(current);
  return aliases.map((alias) => alias.trim()).filter(Boolean);
}

/** Reports, for each regex alias, how it fares against an example text. */
export function testRegexAliases(
  aliases: string[],
  example: string,
  caseSensitive: boolean
): AliasTestOutcome[] {
  return aliases.map((alias) => {
    const error = regexError(alias, caseSensitive);
    if (error !== undefined) return { alias, status: "invalid", error };
    const pattern = compileAlias(alias, caseSensitive, true);
    if (!pattern) return { alias, status: "invalid", error: "Empty pattern" };
    if (pattern.matchesWhole(example)) return { alias, status: "match" };
    const matched = pattern.findSpans(example).map(({ start, end }) => example.slice(start, end));
    return matched.length > 0 ? { alias, status: "partial", matched } : { alias, status: "none" };
  });
}

function regexError(source: string, caseSensitive: boolean): string | undefined {
  try {
    new RegExp(source.trim(), caseSensitive ? "" : "i");
    return undefined;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return message.replace(/^Invalid regular expression: \/.*\/[a-z]*: /s, "");
  }
}

function buildAlias(
  alias: string,
  caseSensitive: boolean,
  regex: boolean
): CompiledAlias | undefined {
  const trimmed = alias.trim();
  if (!trimmed) return undefined;
  if (regex) return regexAlias(trimmed, trimmed, "", caseSensitive);
  const legacy = trimmed.match(LEGACY_REGEX_ALIAS);
  return legacy
    ? regexAlias(trimmed, legacy[1], legacy[2], caseSensitive)
    : literalAlias(trimmed, caseSensitive);
}

function regexAlias(
  alias: string,
  source: string,
  flags: string,
  caseSensitive: boolean
): CompiledAlias | undefined {
  const requested = new Set(flags.split(""));
  if (!caseSensitive) requested.add("i");
  const base = [...requested].filter((flag) => flag !== "g").join("");
  try {
    const scanning = new RegExp(source, `${base}g`);
    const whole = new RegExp(`^(?:${source})$`, base);
    return {
      alias,
      isRegex: true,
      requiresWordBoundaries: false,
      matchesWhole: (text) => whole.test(text),
      findSpans: (line) => {
        const spans: AliasSpan[] = [];
        scanning.lastIndex = 0;
        let match = scanning.exec(line);
        while (match) {
          if (match[0].length > 0) {
            spans.push({ start: match.index, end: match.index + match[0].length });
          } else {
            scanning.lastIndex++;
          }
          match = scanning.exec(line);
        }
        return spans;
      }
    };
  } catch {
    return undefined;
  }
}

function literalAlias(alias: string, caseSensitive: boolean): CompiledAlias {
  const sought = caseSensitive ? alias : alias.toLocaleLowerCase();
  return {
    alias,
    isRegex: false,
    requiresWordBoundaries: true,
    matchesWhole: (text) =>
      (caseSensitive ? text : text.toLocaleLowerCase()) === sought,
    findSpans: (line) => {
      const haystack = caseSensitive ? line : line.toLocaleLowerCase();
      const spans: AliasSpan[] = [];
      let start = haystack.indexOf(sought);
      while (start >= 0) {
        spans.push({ start, end: start + sought.length });
        start = haystack.indexOf(sought, start + 1);
      }
      return spans;
    }
  };
}
