import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { expect, type Page } from '@playwright/test';

const axeSource = readFileSync(
  createRequire(import.meta.url).resolve('axe-core/axe.min.js'),
  'utf8'
);

export const auditModes = [
  { name: 'desktop light', width: 1400, height: 900, colorScheme: 'light' },
  { name: 'desktop dark', width: 1400, height: 900, colorScheme: 'dark' },
  { name: 'mobile light', width: 390, height: 844, colorScheme: 'light' },
] as const;

export type AuditedRoute = {
  path: string;
  ready: string | RegExp;
  knownViolations?: string[];
};

export async function expectAccessible(page: Page, route: AuditedRoute): Promise<void> {
  await expect(page.getByText(route.ready).filter({ visible: true }).first()).toBeVisible({
    timeout: 15000,
  });
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((animation) => animation.effect?.getComputedTiming().endTime !== Infinity)
        .map((animation) => animation.finished.catch(() => null))
    )
  );
  await page.evaluate(axeSource);
  const violations = await page.evaluate(async () => {
    const axe = (window as unknown as { axe: { run: Function } }).axe;
    const result = await axe.run(document, {
      runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
    });
    return result.violations.map((violation: { id: string; nodes: Array<{ html: string }> }) => ({
      rule: violation.id,
      elements: violation.nodes.slice(0, 5).map((node) => node.html.slice(0, 160)),
    })) as Array<{ rule: string; elements: string[] }>;
  });
  const known = new Set(route.knownViolations ?? []);
  expect.soft(
    violations.filter((violation) => !known.has(violation.rule)),
    `new accessibility violations on ${route.path}`
  ).toEqual([]);
}

export async function expectAccessibleInAllModes(page: Page, route: AuditedRoute): Promise<void> {
  for (const mode of auditModes) {
    await page.emulateMedia({ colorScheme: mode.colorScheme });
    await page.setViewportSize({ width: mode.width, height: mode.height });
    await expect(page.locator('html')).toHaveAttribute('data-da-theme', mode.colorScheme);
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
    await expectAccessible(page, route);
    if (process.env.CAPTURE_DIR) {
      const name = `${route.path.replace(/\W/g, '_')}-${mode.name.replace(' ', '-')}`;
      await page.screenshot({ path: `${process.env.CAPTURE_DIR}/${name}.png`, fullPage: true });
    }
  }
}
