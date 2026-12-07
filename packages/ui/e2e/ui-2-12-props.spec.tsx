import { expect, test } from '@playwright/experimental-ct-react';
import { Pieces, StackedDialogs, WideDialog } from './ui-2-12-props.story';

test('a dialog opened over another takes focus, sits above it, and Escape closes only the top one', async ({
  mount,
  page,
}) => {
  await mount(<StackedDialogs />);
  const roots = page.locator('.pr-dialog');
  await expect(roots).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'Control encima' })).toBeFocused();

  const levels = await roots.evaluateAll((els) => els.map((el) => Number(getComputedStyle(el).zIndex)));
  expect(levels).toEqual([100, 400]);
  expect(
    await page.getByRole('button', { name: 'Control encima' }).evaluate((el) => {
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + 2, r.top + 2);
      return !!hit && el.contains(hit);
    }),
  ).toBe(true);

  await page.keyboard.press('Escape');
  await expect(roots).toHaveCount(1);
  await expect(page.getByRole('dialog', { name: 'Base' })).toBeVisible();
});

for (const [size, width] of [['3xl', 1220], ['5xl', 1480]] as const) {
  test(`size ${size} caps the panel at ${width}px`, async ({ mount, page }) => {
    await page.setViewportSize({ width: 1600, height: 800 });
    await mount(<WideDialog size={size} />);
    const box = await page.locator('.pr-dialog__panel').boundingBox();
    expect(Math.round(box!.width)).toBe(width);
  });
}

test('compact PageHeader is tighter, Avatar and ProgressBar new props render, header action does not toggle', async ({
  mount,
  page,
}) => {
  await mount(<Pieces />);
  const normal = await page.getByTestId('default-header').boundingBox();
  const compact = await page.getByTestId('compact-header').boundingBox();
  expect(compact!.height).toBeLessThan(normal!.height);
  const lead = page.locator('[data-testid="compact-header"] .pr-page-header__lead');
  const eyebrow = await lead.locator('.pr-page-header__eyebrow').boundingBox();
  const title = await lead.locator('.pr-page-header__title').boundingBox();
  expect(Math.abs(eyebrow!.y + eyebrow!.height / 2 - (title!.y + title!.height / 2))).toBeLessThan(8);

  await expect(page.getByTestId('avatar').locator('img')).toHaveCount(0);
  const dangerFill = await page
    .getByTestId('danger')
    .locator('.pr-progress-bar__fill')
    .evaluate((el) => getComputedStyle(el).backgroundColor);
  const warningFill = await page
    .getByTestId('warning')
    .locator('.pr-progress-bar__fill')
    .evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(dangerFill).not.toBe(warningFill);
  expect(
    await page.getByTestId('max').locator('.pr-progress-bar__fill').evaluate((el) => (el as HTMLElement).style.width),
  ).toBe('75%');

  await page.getByRole('button', { name: 'Limpiar' }).click();
  await expect(page.getByTestId('clicks')).toHaveText('1');
  await expect(page.getByRole('button', { name: 'Filtros' })).toHaveAttribute('aria-expanded', 'false');
});
