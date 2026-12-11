import { expect, Page } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";

/** WCAG 2.0–2.2 A/AA plus axe's best practices. */
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];

export async function expectNoViolations(page: Page) {
  // Mid-fade-in elements are partly transparent, which axe reads as low contrast.
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== "running")
  );
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const summary = violations.map((v) => ({
    rule: v.id,
    help: v.help,
    nodes: v.nodes.slice(0, 5).map((n) => `${n.target.join(" ")} — ${n.html.slice(0, 160)}`)
  }));
  expect(summary).toEqual([]);
}
