import { expect, test } from '@playwright/experimental-ct-react';
import { CompactVariants } from './compact-variants.story';

const capture = process.env.PR_CAPTURE_COMPACT_VARIANTS === '1';

test('the display StatTile sets its figure in Bebas Neue and keeps the default tile unchanged', async ({
  mount,
  page,
}) => {
  await mount(<CompactVariants />);
  if (capture) {
    await page.screenshot({
      path: 'test-results/compact-variants-light.png',
      fullPage: true,
      animations: 'disabled',
    });
  }
  const display = page.getByTestId('display-tiles').locator('.pr-stat-tile__value').first();
  const plain = page.getByTestId('default-tiles').locator('.pr-stat-tile__value').first();
  expect(await display.evaluate((node) => getComputedStyle(node).fontFamily)).toContain('Bebas Neue');
  expect(await display.evaluate((node) => getComputedStyle(node).fontSize)).toBe('40px');
  expect(await plain.evaluate((node) => getComputedStyle(node).fontFamily)).not.toContain('Bebas Neue');
  expect(await plain.evaluate((node) => getComputedStyle(node).fontSize)).toBe('28px');

  const roseDisplay = page.getByTestId('display-tiles').locator('.pr-stat-tile--rose');
  expect(await roseDisplay.evaluate((node) => getComputedStyle(node).backgroundImage)).toContain(
    'linear-gradient',
  );
  const rosePlain = page.getByTestId('default-tiles').locator('.pr-stat-tile--rose');
  expect(await rosePlain.evaluate((node) => getComputedStyle(node).backgroundImage)).toBe('none');
});

test('the display StatTile keeps a long label on one line', async ({ mount, page }) => {
  await mount(<CompactVariants />);
  const tiles = page.getByTestId('display-tiles').locator('.pr-stat-tile');
  const label = tiles.first().locator('.pr-stat-tile__label');
  await expect(label).toHaveCSS('white-space', 'nowrap');
  await expect(label).toHaveCSS('text-overflow', 'ellipsis');
  expect(await label.evaluate((node) => node.scrollWidth > node.clientWidth)).toBe(true);

  // The long label does not push its figure below the figures of the other tiles.
  const tops = await tiles.locator('.pr-stat-tile__value').evaluateAll((nodes) =>
    nodes.map((node) => Math.round(node.getBoundingClientRect().top)),
  );
  expect(new Set(tops).size).toBe(1);
});

test('a compact chip is a 28px pill with a 40px hit area and a tone tint when active', async ({
  mount,
  page,
}) => {
  await mount(<CompactVariants />);
  const row = page.getByRole('group', { name: 'Estado compacto' });
  const pending = row.getByRole('button', { name: /Pendiente/ });
  const box = (await pending.boundingBox())!;
  expect(Math.round(box.height)).toBe(28);

  // 5px above the visible pill still lands on the chip.
  const hit = await page.evaluate(
    ([x, y]) => document.elementFromPoint(x!, y!)?.closest('.pr-filter-chip')?.textContent ?? null,
    [box.x + box.width / 2, box.y - 5],
  );
  expect(hit).toContain('Pendiente');

  const [color, background] = await pending.evaluate((node) => {
    const style = getComputedStyle(node);
    return [style.color, style.backgroundColor];
  });
  expect(color).not.toBe(background);
  // Tinted, not ink: the warning chip does not take the page foreground.
  const ink = await page.evaluate(() =>
    getComputedStyle(document.querySelector('main')!).color,
  );
  expect(background).not.toBe(ink);

  await row.getByRole('button', { name: /Todas/ }).click();
  const all = row.getByRole('button', { name: /Todas/ });
  await expect(all).toHaveCSS('background-color', ink);

  const defaultChip = page.getByRole('group', { name: 'Estado', exact: true }).getByRole('button').first();
  expect(Math.round((await defaultChip.boundingBox())!.height)).toBeGreaterThanOrEqual(40);
});

test('the compact segmented control is 40px in all with a black active pill', async ({
  mount,
  page,
}) => {
  await mount(<CompactVariants />);
  const group = page.getByRole('radiogroup', { name: 'Vista compacta' });
  expect(Math.round((await group.boundingBox())!.height)).toBe(40);
  const checked = group.getByRole('radio', { checked: true });
  expect(Math.round((await checked.boundingBox())!.height)).toBe(32);
  const ink = await page.evaluate(() => getComputedStyle(document.querySelector('main')!).color);
  expect(await checked.evaluate((node) => getComputedStyle(node).backgroundColor)).toBe(ink);

  await group.getByRole('radio', { name: /Mis/ }).click();
  await expect(group.getByRole('radio', { name: /Mis/ })).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('ArrowRight');
  await expect(group.getByRole('radio', { name: 'Equipo' })).toBeFocused();

});

test('the compact variants follow the dark theme', async ({ mount, page }) => {
  await mount(<CompactVariants dark />);
  const checked = page.getByRole('radiogroup', { name: 'Vista compacta' }).getByRole('radio', {
    checked: true,
  });
  const ink = await page.evaluate(() => getComputedStyle(document.querySelector('main')!).color);
  expect(await checked.evaluate((node) => getComputedStyle(node).backgroundColor)).toBe(ink);
  if (capture) {
    await page.screenshot({
      path: 'test-results/compact-variants-dark.png',
      fullPage: true,
      animations: 'disabled',
    });
  }
});
