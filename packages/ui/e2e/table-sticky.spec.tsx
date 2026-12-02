import { expect, test } from '@playwright/experimental-ct-react';
import { TableStickyStory } from './table-sticky.story';

for (const mode of ['light', 'dark'] as const) {
  test(`keeps the header at the top of an app scroll box (${mode})`, async ({ mount, page }) => {
    await mount(<TableStickyStory mode={mode} />);
    const box = page.getByTestId('scroll-box');
    const header = page.getByRole('columnheader', { name: 'Ruta' });

    await box.evaluate((node) => {
      node.scrollTop = 200;
    });

    const boxTop = (await box.boundingBox())!.y;
    const headerTop = (await header.boundingBox())!.y;
    expect(Math.abs(headerTop - boxTop)).toBeLessThanOrEqual(1);

    const background = await header.evaluate((node) => getComputedStyle(node).backgroundColor);
    expect(background).not.toBe('rgba(0, 0, 0, 0)');
    expect(background).not.toMatch(/, 0\)$/);
  });
}
