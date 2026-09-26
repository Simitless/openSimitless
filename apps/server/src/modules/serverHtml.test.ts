import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Every interpolation into HTML the server writes itself is escaped, or says
 * why it is not.
 *
 * The platform renders React nearly everywhere, which escapes by
 * construction. The exceptions are easy to forget precisely because there are
 * so few: an SEO page for a crawler that will not run JavaScript, a printable
 * document, a transactional email, the landing an emailed link opens. Each is
 * a template literal, and each `${}` in one is a decision somebody has to make
 * again from scratch.
 *
 * The audit that produced this found the same shape as the write-path one
 * before it — a rule applied at every door but a few:
 *
 * - `metaPage` escaped its title four times and handed it to `JSON.stringify`
 *   the fifth, which leaves `</script>` alone. An application's name became
 *   markup on a page anonymous visitors read.
 * - A document's `<title>` was never escaped at all.
 * - An email's body was escaped and the `<h2>` built from its subject was not,
 *   though both come from the same parameter.
 *
 * Reviewing the *escapes* finds none of those; they all look diligent. Only
 * reviewing the *interpolations* does, which is what this reads. It is a
 * source scan, so it proves the shape of the code and not the behaviour of a
 * response — `seo.test.ts`, `emailTemplates.test.ts` and
 * `html-injection.spec.ts` prove the behaviour. This is what stops the next
 * literal being written without one.
 */

const SERVER_SRC = join(__dirname, "..");

/** Expressions that cannot carry markup out of their value. */
const SAFE = [
  /^escapeHtml\(/,
  /^scriptJson\(/,
  // A nested template literal: the scanner reports it separately, on its own
  // terms, so auditing it twice would only mean writing the same exemption in
  // two shapes.
  /`/,
  // Numbers and dates have no markup in them.
  /\.length$/,
  /\.toISOString\(\)$/,
];

/**
 * Interpolations that are not escaped and should not be, each with its
 * reason.
 *
 * An exemption that stops matching fails the test as loudly as a missing
 * escape. A stale reason is worse than no reason, because it reads as though
 * somebody checked.
 */
const EXEMPT: Record<string, Record<string, string>> = {
  "modules/seo.ts": {
    title: "bound to escapeHtml(input.title) at the top of metaPage",
    description: "bound to escapeHtml(input.description) at the top of metaPage",
    lang: "a member of SITE_LOCALES, which is a literal array in this file",
    'input.image ? "summary_large_image" : "summary"': "a choice between two literals here",
    'head.join("")': "the head, assembled in this function from parts that are escaped there",
    alternates: "assembled two lines above from escaped URLs",
    'items.join("")': "assembled in this function from escaped URLs",
  },
  "modules/emailTemplates.ts": {
    unsubscribeUrl:
      "built in this file from BETTER_AUTH_URL, a typed user id, a category checked against two literals, and a hex HMAC",
    'locale === "fr" ? "Se désabonner de ces e-mails" : "Unsubscribe from these emails"':
      "a choice between two literals here",
    "rendered.body": "a template's own output, escaped by the template that rendered it",
    footer: "assembled three lines above",
  },
  "routes/docTemplates.ts": {
    html: "the rendered document, sanitised by sanitizeTemplateBody when the template was saved",
    body: "the concatenated documents, each sanitised when its template was saved",
  },
  "routes/me.ts": {
    url: "built one line above from BETTER_AUTH_URL and a hex token this process generated",
    title: "one of three literals in this function",
    body: "one of three literals in this function, and the address in it is escaped where it is bound",
    c: 'checked against exactly "notifications" and "product" before this line runs',
  },
  "routes/meta.ts": {
    SWAGGER_INIT:
      "a constant script in this file, admitted by the hash SWAGGER_CSP computes from the same constant",
  },
  "modules/storage.ts": {
    "part.partNumber": "an integer, bounded 1..10000 by the route's schema",
  },
};

interface Literal {
  file: string;
  statics: string[];
  expressions: string[];
}

/**
 * One line, one space between words. An exemption is keyed by the expression
 * it excuses, and the expression's line breaks are the formatter's business:
 * without this, running Biome over a file silently retires the exemptions in
 * it, which is the failure mode this whole test exists to avoid.
 */
function normalise(expression: string): string {
  return expression.trim().replace(/\s+/g, " ");
}

interface Frame {
  statics: string[];
  expressions: string[];
  /** 0 = in the literal's text; >0 = inside `${…}`, counting braces. */
  depth: number;
  /** The enclosing expression's text, held while a nested literal is read. */
  pending?: string;
}

/**
 * Every template literal in a file, split into its static parts and its
 * interpolations.
 *
 * A hand-written scanner rather than a regex, because the interesting cases
 * nest — `escapeHtml(`${origin}${path}`)` inside an outer literal — and a
 * regex that stops at the first backtick reports the outer literal as ending
 * in the middle of itself. That is how an audit misses the exact line it was
 * written for. Quotes and comments are skipped for the same reason: an
 * apostrophe in a comment must not open a string that swallows the file.
 */
function templateLiterals(file: string, source: string): Literal[] {
  const found: Literal[] = [];
  const stack: Frame[] = [];
  let index = 0;
  let current = "";

  while (index < source.length) {
    const char = source[index]!;
    const next = source[index + 1];
    const frame = stack[stack.length - 1];

    if (!frame) {
      if (char === "/" && next === "/") {
        const end = source.indexOf("\n", index);
        if (end === -1) break;
        index = end;
        continue;
      }
      if (char === "/" && next === "*") {
        index = source.indexOf("*/", index + 2) + 2;
        continue;
      }
      if (char === '"' || char === "'") {
        index += 1;
        while (index < source.length && source[index] !== char) {
          index += source[index] === "\\" ? 2 : 1;
        }
        index += 1;
        continue;
      }
      if (char === "`") {
        stack.push({ statics: [], expressions: [], depth: 0 });
        current = "";
        index += 1;
        continue;
      }
      index += 1;
      continue;
    }

    if (frame.depth === 0) {
      if (char === "\\") {
        current += source.slice(index, index + 2);
        index += 2;
        continue;
      }
      if (char === "$" && next === "{") {
        frame.statics.push(current);
        current = "";
        frame.depth = 1;
        index += 2;
        continue;
      }
      if (char === "`") {
        frame.statics.push(current);
        found.push({ file, statics: frame.statics, expressions: frame.expressions });
        stack.pop();
        const parent = stack[stack.length - 1];
        current = parent?.pending ?? "";
        if (parent) parent.pending = undefined;
        index += 1;
        continue;
      }
      current += char;
      index += 1;
      continue;
    }

    // Inside `${ … }`.
    if (char === "`") {
      // Keep the expression text so far, and read the nested literal; the
      // backtick left in its place is what the SAFE rule above matches.
      frame.pending = `${current}\`…\``;
      stack.push({ statics: [], expressions: [], depth: 0 });
      current = "";
      index += 1;
      continue;
    }
    if (char === "{") frame.depth += 1;
    if (char === "}") {
      frame.depth -= 1;
      if (frame.depth === 0) {
        frame.expressions.push(current);
        current = "";
        index += 1;
        continue;
      }
    }
    current += char;
    index += 1;
  }
  return found;
}

/** Does this literal put its interpolations into markup? */
function isHtml(statics: string[]): boolean {
  return statics.some((part) => /<\s*[a-zA-Z!/]/.test(part));
}

function serverFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (name !== "node_modules") serverFiles(path, out);
    } else if (name.endsWith(".ts") && !name.endsWith(".test.ts")) {
      out.push(path);
    }
  }
  return out;
}

describe("the HTML the server writes itself", () => {
  const literals = serverFiles(SERVER_SRC)
    .flatMap((path) =>
      templateLiterals(path.slice(SERVER_SRC.length + 1), readFileSync(path, "utf8")),
    )
    .filter((literal) => isHtml(literal.statics));

  it("finds the pages and mails it is meant to be auditing", () => {
    // A scanner that gives up — a parse it cannot follow, a file renamed —
    // looks exactly like a codebase with nothing wrong, so say out loud what
    // has to be in range for a pass to mean anything.
    const files = new Set(literals.map((literal) => literal.file));
    expect(files).toContain("modules/seo.ts");
    expect(files).toContain("modules/emailTemplates.ts");
    expect(files).toContain("modules/docTemplates.ts");
    expect(files).toContain("routes/docTemplates.ts");
    expect(files).toContain("routes/me.ts");
    expect(literals.length).toBeGreaterThan(40);
  });

  it("escapes every interpolation, or says why it does not", () => {
    const unescaped: string[] = [];
    for (const literal of literals) {
      for (const raw of literal.expressions) {
        const expression = normalise(raw);
        if (SAFE.some((pattern) => pattern.test(expression))) continue;
        if (EXEMPT[literal.file]?.[expression]) continue;
        unescaped.push(`${literal.file}: \${${expression}}`);
      }
    }
    expect(unescaped).toEqual([]);
  });

  it("has no exemption that has stopped matching, and none without a reason", () => {
    const seen = new Set(
      literals.flatMap((literal) =>
        literal.expressions.map((expression) => `${literal.file} ${normalise(expression)}`),
      ),
    );
    const stale: string[] = [];
    for (const [file, entries] of Object.entries(EXEMPT)) {
      for (const [expression, reason] of Object.entries(entries)) {
        expect(reason.length).toBeGreaterThan(20);
        if (!seen.has(`${file} ${expression}`)) stale.push(`${file}: \${${expression}}`);
      }
    }
    expect(stale).toEqual([]);
  });
});
