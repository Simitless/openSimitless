import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Which screens are still English, on purpose or otherwise.
 *
 * `i18n.test.ts` proves the twelve dictionaries agree with each other. It
 * cannot see the screens that never ask them anything, and that is where the
 * gap was: 42 of the 74 substantial components go through `useT`, and the
 * other 32 render English regardless of what the reader chose. Somebody
 * switching to Français gets translated records and an English dashboard,
 * workflow editor and settings panel.
 *
 * The docs said otherwise — FEATURES claimed "every maker screen" and the
 * roadmap row for B48 was titled "all of them". Both were true of the surfaces
 * that milestone touched and neither was true of the app. Corrected in the
 * same commit as this file, because the fix for a claim that drifted is a
 * check that fails when it drifts again.
 *
 * **This is a lock, not a target.** Being on the list is not automatically a
 * bug: a public marketing page is written in one language on purpose, and
 * `flowCanvasKit` is layout with almost no prose. What the lock prevents is a
 * *new* English-only screen appearing without anybody deciding that. Translate
 * one and this test fails until you delete its line, which is the pleasant
 * direction to be failed in.
 */

const here = dirname(fileURLToPath(import.meta.url));

/**
 * Small files are excluded because the threshold is doing the same job a human
 * reviewer would: a 40-line wrapper with one heading is not what "an English
 * screen" means, and listing every one of them would bury the fifteen that
 * matter.
 *
 * **Code lines, not file lines.** B76 added a comment to `EditDrawer.tsx` and
 * pushed a 59-line file over the line, so a component with no prose of its
 * own — its one heading comes from a prop — was reported as a new screen that
 * had gone out untranslated. A threshold that grows when somebody explains
 * themselves argues against the house style in `CLAUDE.md`, and it measures
 * the wrong thing: what makes a screen substantial is how much of it there is
 * to read, not how much of it is about why.
 */
const SUBSTANTIAL_LINES = 60;

/** A file's own lines, with comments and blanks taken out. */
function codeLines(source: string): number {
  let inBlock = false;
  let count = 0;
  for (const raw of source.split("\n")) {
    const line = raw.trim();
    if (inBlock) {
      // A block comment's closing line can carry code after it; rare enough
      // in this codebase that counting it as comment is the honest default.
      if (line.includes("*/")) inBlock = false;
      continue;
    }
    if (line === "" || line.startsWith("//")) continue;
    if (line.startsWith("{/*") || line.startsWith("/*")) {
      if (!line.includes("*/")) inBlock = true;
      continue;
    }
    count += 1;
  }
  return count;
}

/** Screens that do not go through the dictionaries today. Sorted, and exact. */
const ENGLISH_ONLY = [
  "components/AppSmtpPanel.tsx",
  "components/BackupsPanel.tsx",
  "components/DocTemplatesPanel.tsx",
  "components/ExternalFieldWidget.tsx",
  "components/ExternalViewFrame.tsx",
  "components/FeedbackWidget.tsx",
  "components/FilePreview.tsx",
  "components/FilterBuilder.tsx",
  // Not English-only so much as wordless: a button and a positioned panel,
  // whose label and items are the caller's (and are translated there). It is
  // here because the test's notion of a screen is "sixty lines of component",
  // and positioning a menu inside the window takes about that many.
  "components/FloatingMenu.tsx",
  "components/GroupRulesEditor.tsx",
  "components/LicenceControls.tsx",
  // Wordless too: it places blocks whose titles and contents are the caller's.
  "components/RecordPage.tsx",
  "components/RecordRulesEditor.tsx",
  "components/RolesPanel.tsx",
  "components/TemplateGallery.tsx",
  "components/WizardFlowchart.tsx",
  "components/WizardsSection.tsx",
  "components/WorkflowConfigField.tsx",
  "components/WorkflowFlowchart.tsx",
  "components/dashboardRender.tsx",
  "components/flowCanvasKit.tsx",
  "pages/AdminPage.tsx",
  "pages/DashboardsPage.tsx",
  // The three public pages POSITION.md asked for are marketing prose, argued
  // in one language on purpose — a machine-flavoured Gaelic security claim
  // would be worse than an English one, and B52's rule was about the surfaces
  // a *visitor to somebody's app* meets, not about ours.
  "pages/HowWeComparePage.tsx",
  "pages/InvitationsPage.tsx",
  "pages/LegalPage.tsx",
  "pages/MarketplaceListingPage.tsx",
  "pages/MarketplacePage.tsx",
  "pages/NotificationsPage.tsx",
  "pages/SecurityPage.tsx",
  "pages/TemplateDemoPage.tsx",
  "pages/TemplatesPage.tsx",
  "pages/WelcomePage.tsx",
  "pages/YourDataPage.tsx",
];

function substantialScreens(): string[] {
  const found: string[] = [];
  for (const folder of ["pages", "components"]) {
    for (const name of readdirSync(join(here, folder))) {
      if (!name.endsWith(".tsx") || name.endsWith(".test.tsx")) continue;
      const path = `${folder}/${name}`;
      const source = readFileSync(join(here, path), "utf8");
      if (codeLines(source) < SUBSTANTIAL_LINES) continue;
      found.push(path);
    }
  }
  return found.sort();
}

const translated = (path: string): boolean =>
  readFileSync(join(here, path), "utf8").includes('t("');

describe("which screens speak the reader's language", () => {
  it("finds the screens at all", () => {
    // A source-level check whose search silently stops matching passes every
    // assertion after it. This is the one that would notice.
    const screens = substantialScreens();
    expect(screens.length).toBeGreaterThan(60);
    expect(screens).toContain("components/EntriesTable.tsx");
  });

  it("has no English-only screen that is not on the list", () => {
    const surprises = substantialScreens().filter(
      (path) => !translated(path) && !ENGLISH_ONLY.includes(path),
    );
    expect(
      surprises,
      "a new screen went out in English only. Translate it with the /i18n-key skill, or add it to ENGLISH_ONLY with a reason",
    ).toEqual([]);
  });

  it("keeps no stale entry for a screen that has since been translated", () => {
    // The pleasant failure: translating a screen fails this until its line is
    // deleted, so the list cannot quietly overstate how much is left.
    const stale = ENGLISH_ONLY.filter((path) => translated(path));
    expect(stale, "these are translated now — delete them from ENGLISH_ONLY").toEqual([]);
  });

  it("keeps no entry for a file that no longer exists", () => {
    const screens = substantialScreens();
    const gone = ENGLISH_ONLY.filter((path) => !screens.includes(path));
    expect(gone, "renamed or deleted — update ENGLISH_ONLY").toEqual([]);
  });

  it("reports how much of the app the reader actually gets", () => {
    // Not an assertion so much as a number the docs have to match: FEATURES
    // §16 quotes this ratio, and a claim of "every maker screen" was what
    // this file was written to stop.
    const screens = substantialScreens();
    const done = screens.filter(translated).length;
    expect(done + ENGLISH_ONLY.length).toBe(screens.length);
  });
});
