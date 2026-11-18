/**
 * Another person's cursor in a shared rich-text field: a thin line where
 * they are, and their name on a small tag above it.
 *
 * The collaboration extension draws this by default as a `span` holding a
 * `div` with the name, and ships **no styles** for either — its documentation
 * gives a stylesheet to copy. None was ever copied here. Unstyled, the `div`
 * is a block in the middle of the text: the colleague's name ran the full
 * width of the editor on a line of its own, splitting the sentence — the
 * word, if they were in the middle of one — wherever their cursor was.
 *
 * It was also somewhere a click could land. The name was the last text on
 * its line, so clicking at the end of that line to carry on from where the
 * other person had stopped put the browser's caret *inside the name*, which
 * is not editable. The editor notices and moves it into the text about 20 ms
 * later; anything typed sooner than that went nowhere. A person does not
 * type within 20 ms of a click, which is how this went unseen, but a test
 * does, and `collab.spec.ts` lost the first few characters about one run in
 * thirty for as long as it existed (B97).
 *
 * So the tag is out of the text's flow, cannot be selected and does not take
 * the pointer. The styles are set here, on the elements, rather than in the
 * web app's stylesheet: a field kind is a plugin, and a plugin that looks
 * right only when its host remembered some CSS is the fault this fixes.
 */

/** #rrggbb as a relative luminance, 0 (black) to 1 (white). WCAG 2's formula. */
export function luminance(hex: string): number {
  const channel = (start: number) => {
    const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

// Black, not the near-black the rest of the interface uses for text. With
// `#111827` the worst background comes out at 4.2:1, under the line; the
// test over the whole colour cube is what found that.
const DARK = "#000000";
const LIGHT = "#ffffff";

/** The contrast ratio between two colours, 1 to 21. */
export function contrast(first: string, second: string): number {
  const [lighter, darker] = [luminance(first), luminance(second)].sort((a, b) => b - a) as [
    number,
    number,
  ];
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * The text colour to put on a tag of this colour.
 *
 * A person's colour is whatever their id hashes to, so the name on it cannot
 * be one fixed colour: white on yellow and near-black on blue are both
 * unreadable. Whichever of black and white contrasts more is at least 4.5:1
 * against any background at all — the two ratios cross at 4.58 — which is
 * the line the accessibility spec holds text to.
 */
export function readableOn(background: string): string {
  if (!/^#[0-9a-f]{6}$/i.test(background)) return DARK;
  return contrast(background, LIGHT) >= contrast(background, DARK) ? LIGHT : DARK;
}

/** The element drawn at another person's cursor. */
export function renderCaret(user: { name?: string; color?: string }): HTMLElement {
  const color = typeof user.color === "string" ? user.color : "#6b7280";
  const caret = document.createElement("span");
  caret.classList.add("collaboration-carets__caret");
  Object.assign(caret.style, {
    position: "relative",
    // A line with no width of its own: the text must not move when somebody
    // else's cursor passes through it.
    marginLeft: "-1px",
    marginRight: "-1px",
    borderLeft: `1px solid ${color}`,
    borderRight: `1px solid ${color}`,
    pointerEvents: "none",
    wordBreak: "normal",
  });
  const label = document.createElement("div");
  label.classList.add("collaboration-carets__label");
  Object.assign(label.style, {
    position: "absolute",
    top: "-1.4em",
    left: "-1px",
    padding: "0.1rem 0.3rem",
    borderRadius: "3px 3px 3px 0",
    backgroundColor: color,
    color: readableOn(color),
    fontSize: "0.75rem",
    fontStyle: "normal",
    fontWeight: "600",
    lineHeight: "normal",
    whiteSpace: "nowrap",
    // Not text: it cannot hold the caret and a click goes through it.
    userSelect: "none",
    pointerEvents: "none",
  });
  label.textContent = user.name ?? "";
  caret.append(label);
  return caret;
}
