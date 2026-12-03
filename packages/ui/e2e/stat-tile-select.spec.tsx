import { expect, test } from '@playwright/experimental-ct-react';
import { StatTileSelect, StatTileTruncate } from './stat-tile-select.story';

test('a StatTile button rings when active and moves the choice on click', async ({ mount, page }) => {
  await mount(<StatTileSelect />);
  const mine = page.getByRole('button', { name: /Asignadas a mí/ });
  const team = page.getByRole('button', { name: /Abiertas del equipo/ });
  await expect(mine).toHaveAttribute('aria-pressed', 'true');
  await expect(team).toHaveAttribute('aria-pressed', 'false');
  // The ring is two spread shadows (offset, then accent); an idle tile has none.
  await expect(mine).toHaveCSS('box-shadow', /0px 0px 0px 4px/);
  await expect(team).not.toHaveCSS('box-shadow', /0px 0px 0px 4px/);
  expect(await team.evaluate((node) => getComputedStyle(node).textAlign)).toBe('start');
  await team.click();
  await expect(team).toHaveAttribute('aria-pressed', 'true');
  await expect(mine).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByText('Sin botón')).toBeVisible();
  expect(await page.getByRole('button', { name: /Sin botón/ }).count()).toBe(0);
});

for (const dark of [false, true]) {
  test(`a checked brand option takes the accent gradient in every size (${dark ? 'dark' : 'light'})`, async ({
    mount,
    page,
  }) => {
    await mount(<StatTileSelect dark={dark} />);
    for (const size of ['md', 'lg', 'compact']) {
      const group = page.getByRole('radiogroup', { name: `Vista ${size}` });
      const brand = group.getByRole('radio', { name: 'IA' });
      expect(await brand.evaluate((node) => getComputedStyle(node).backgroundImage)).toBe('none');
      await brand.click();
      expect(await brand.evaluate((node) => getComputedStyle(node).backgroundImage)).toContain(
        'linear-gradient',
      );
      await expect(brand).toHaveCSS('color', 'rgb(26, 26, 26)');
      await group.getByRole('radio', { name: 'Mías' }).click();
      await expect(group.getByRole('radio', { name: 'Mías' })).toHaveAttribute('title', 'Asignadas a mí');
    }
  });
}

for (const [width, name] of [
  [1280, 'desktop'],
  [360, 'narrow'],
] as const) {
  test(`a truncated StatTile label never widens its tile or the page (${name})`, async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await mount(<StatTileTruncate />);
    const grid = page.getByTestId('truncate-grid');
    const tiles = grid.locator('.pr-stat-tile');
    await expect(tiles).toHaveCount(4);
    const cols = (await grid.evaluate((node) => getComputedStyle(node).gridTemplateColumns))
      .split(' ')
      .map(parseFloat);
    const boxes = await tiles.evaluateAll((nodes) =>
      nodes.map((node) => {
        const label = node.querySelector('.pr-stat-tile__label') as HTMLElement;
        return {
          width: node.getBoundingClientRect().width,
          scroll: label.scrollWidth,
          client: label.clientWidth,
          ellipsis: getComputedStyle(label).textOverflow,
        };
      }),
    );
    boxes.forEach((box, index) => {
      // One column on a phone, four from 1024px up; a tile is never wider than its column.
      expect(box.width, `tile ${index}`).toBeLessThanOrEqual(cols[index % cols.length]! + 0.5);
      expect(box.ellipsis).toBe('ellipsis');
    });
    for (const index of width < 1024 ? [0] : [0, 1, 2]) {
      expect(boxes[index]!.scroll, `label ${index}`).toBeGreaterThan(boxes[index]!.client);
    }
    expect(boxes[3]!.scroll).toBeLessThanOrEqual(boxes[3]!.client);
    // The page itself does not scroll sideways, and a tile alone in a flex row stays inside it.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const loose = await page
      .getByTestId('truncate-loose')
      .locator('.pr-stat-tile')
      .evaluate((node) => node.getBoundingClientRect().width);
    expect(loose).toBeLessThanOrEqual(width - 48 + 0.5);
  });
}
