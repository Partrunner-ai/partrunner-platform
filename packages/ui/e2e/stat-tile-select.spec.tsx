import { expect, test } from '@playwright/experimental-ct-react';
import { StatTileSelect } from './stat-tile-select.story';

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
