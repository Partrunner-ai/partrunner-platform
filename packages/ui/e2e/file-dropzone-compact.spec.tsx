import { expect, test, type Page } from '@playwright/experimental-ct-react';
import { FileDropzoneCompact } from './file-dropzone-compact.story';

/** Set UI_GAPS2_SHOTS to a folder to save the screenshots used in review. */
const shots = process.env.UI_GAPS2_SHOTS;

async function dragOver(page: Page) {
  await page.getByLabel('Arrastra aquí').evaluate((node) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File(['x'], 'arrastrado.csv', { type: 'text/csv' }));
    node.closest('.pr-file-dropzone')?.dispatchEvent(
      new DragEvent('dragenter', { bubbles: true, cancelable: true, dataTransfer: transfer }),
    );
  });
  await expect(page.getByTestId('compact-drag').locator('.pr-file-dropzone')).toHaveAttribute(
    'data-state',
    'drag-active',
  );
}

for (const [mode, dark, width] of [
  ['light', false, 960],
  ['dark', true, 960],
  ['narrow', false, 390],
] as const) {
  test(`compact is a 96px row with the icon beside the text (${mode})`, async ({ mount, page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await mount(<FileDropzoneCompact dark={dark} width={width} />);
    await dragOver(page);

    const zone = page.getByTestId('compact-empty').locator('.pr-file-dropzone');
    const box = (await zone.boundingBox())!;
    expect(Math.round(box.height)).toBe(96);
    const icon = (await zone.locator('.pr-file-dropzone__icon').boundingBox())!;
    const text = (await zone.locator('.pr-file-dropzone__text').boundingBox())!;
    expect(icon.width).toBe(40);
    expect(text.x).toBeGreaterThanOrEqual(icon.x + icon.width + 11);
    expect(Math.abs(icon.y + icon.height / 2 - (text.y + text.height / 2))).toBeLessThanOrEqual(1);
    // The whole box (inside its 1px border) is still the click target.
    const input = (await page.getByLabel('Constancia fiscal').boundingBox())!;
    expect(input.height).toBeCloseTo(box.height - 2, 0);

    const md = (await page.getByTestId('md-default').locator('.pr-file-dropzone').boundingBox())!;
    expect(md.height).toBeGreaterThanOrEqual(160);

    // Selected files list under the row and keep their size on the end edge.
    const withFiles = page.getByTestId('compact-files');
    await expect(withFiles.getByText('rutas-semana-47.csv')).toBeVisible();
    const row = (await withFiles.locator('.pr-file-dropzone__file').last().boundingBox())!;
    const frame = (await withFiles.locator('.pr-file-dropzone').boundingBox())!;
    expect(row.x + row.width).toBeLessThanOrEqual(frame.x + frame.width);

    await expect(page.getByTestId('compact-error').locator('.pr-file-dropzone')).toHaveAttribute(
      'data-state',
      'invalid',
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 16);
    if (shots) {
      await page.locator('main').screenshot({ path: `${shots}/file-dropzone-compact-${mode}.png` });
    }
  });
}

test('the compact focus ring shows on the whole box', async ({ mount, page }) => {
  await mount(<FileDropzoneCompact />);
  await page.getByLabel('Constancia fiscal').focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  const zone = page.getByTestId('compact-empty').locator('.pr-file-dropzone');
  await expect
    .poll(() => zone.evaluate((node) => getComputedStyle(node).boxShadow))
    .not.toBe('none');
});
