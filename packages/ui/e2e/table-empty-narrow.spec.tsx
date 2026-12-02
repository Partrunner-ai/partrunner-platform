import { expect, test } from '@playwright/experimental-ct-react';
import { TableEmptyNarrowStory } from './table-empty-narrow.story';

const capture = process.env.PR_CAPTURE_TABLE_EMPTY === '1';

for (const mode of ['light', 'dark'] as const) {
  test(`the empty title stays inside the visible scroll box at 375px (${mode})`, async ({
    mount,
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 700 });
    await mount(<TableEmptyNarrowStory mode={mode} />);
    const scroll = page.getByRole('region', { name: 'Rutas' });
    const title = page.getByText('Sin rutas para este filtro');
    const table = page.getByRole('table');

    // The table is wider than the scroll box, which is the case under test.
    expect((await table.boundingBox())!.width).toBeGreaterThan((await scroll.boundingBox())!.width);

    const inside = async () => {
      const box = (await scroll.boundingBox())!;
      const text = (await title.boundingBox())!;
      expect(text.x).toBeGreaterThanOrEqual(box.x - 0.5);
      expect(text.x + text.width).toBeLessThanOrEqual(box.x + box.width + 0.5);
    };
    await inside();

    // It stays in view when the header row is scrolled sideways.
    await scroll.evaluate((node) => {
      node.scrollLeft = node.scrollWidth;
    });
    await inside();

    // The headers are wider than the box, so the region stays reachable by keyboard.
    await scroll.evaluate((node) => {
      node.scrollLeft = 0;
    });
    await scroll.focus();
    await expect(scroll).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => scroll.evaluate((node) => node.scrollLeft)).toBeGreaterThan(0);

    if (capture) {
      await scroll.evaluate((node) => {
        node.scrollLeft = 0;
      });
      await page.screenshot({
        path: `test-results/despues-datatable-vacio-375px${mode === 'dark' ? '-oscuro' : ''}.png`,
        animations: 'disabled',
      });
    }
  });
}

for (const [name, maxHeight, width] of [
  ['drops its top border under a sticky header', 240, '0px'],
  ['keeps its top border without a sticky header', undefined, '1px'],
] as const) {
  test(`the empty block ${name}`, async ({ mount, page }) => {
    await mount(<TableEmptyNarrowStory maxHeight={maxHeight} />);
    const block = page.locator('.pr-table__empty-block');
    await expect(block).toHaveCSS('border-top-width', width);
  });
}
