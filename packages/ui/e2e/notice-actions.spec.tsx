import { expect, test, type Locator } from '@playwright/experimental-ct-react';
import { NoticeActions } from './notice-actions.story';

/** Set UI_GAPS2_SHOTS to a folder to save the screenshots used in review. */
const shots = process.env.UI_GAPS2_SHOTS;

const centre = (box: { y: number; height: number }) => box.y + box.height / 2;

/** The box of the first line of the notice text (title, or body when there is no title). */
async function firstLine(notice: Locator) {
  return notice.evaluate((node) => {
    const block = node.querySelector('.pr-notice__title') ?? node.querySelector('.pr-notice__text')!;
    const range = document.createRange();
    range.selectNodeContents(block);
    const first = range.getClientRects()[0]!;
    const lineHeight = parseFloat(getComputedStyle(block).lineHeight);
    const top = block.getBoundingClientRect().top;
    return { y: top, height: lineHeight, glyphTop: first.top };
  });
}

for (const dark of [false, true]) {
  const mode = dark ? 'dark' : 'light';
  test(`one-line notices centre text and action and stay one line tall (${mode})`, async ({
    mount,
    page,
  }) => {
    await mount(<NoticeActions dark={dark} />);
    for (const [id, padding] of [
      ['sm-one-line', 12],
      ['md-one-line', 14],
    ] as const) {
      const notice = page.getByTestId(id);
      const box = (await notice.boundingBox())!;
      const button = (await notice.getByRole('button').boundingBox())!;
      const line = await firstLine(notice);
      expect(Math.abs(centre(button) - centre(line)), id).toBeLessThanOrEqual(1);
      // One 14px × 1.45 line, the padding and the 1px borders: no 40px row.
      expect(box.height, id).toBeLessThanOrEqual(line.height + 2 * padding + 2 + 0.5);
      // The 40px button keeps at least 2px inside the 1px border.
      expect(button.y - box.y, id).toBeGreaterThanOrEqual(3);
      expect(box.y + box.height - (button.y + button.height), id).toBeGreaterThanOrEqual(3);
    }
    if (shots) await page.locator('main').screenshot({ path: `${shots}/notice-after-${mode}.png` });
  });
}

test('a notice with a title keeps the icon and title at the top and the action on the title line', async ({
  mount,
  page,
}) => {
  await mount(<NoticeActions />);
  const notice = page.getByTestId('md-title-body');
  const line = await firstLine(notice);
  const icon = (await notice.locator('.pr-notice__icon').boundingBox())!;
  const button = (await notice.getByRole('button').boundingBox())!;
  expect(Math.abs(centre(icon) - centre(line))).toBeLessThanOrEqual(1);
  expect(Math.abs(centre(button) - centre(line))).toBeLessThanOrEqual(1);
  const body = (await notice.locator('.pr-notice__body').boundingBox())!;
  expect(body.height).toBeGreaterThan(60);
});

test('the dismiss button stays at the end, after the actions', async ({ mount, page }) => {
  await mount(<NoticeActions />);
  const notice = page.getByTestId('sm-dismiss');
  const box = (await notice.boundingBox())!;
  const action = (await notice.getByRole('button', { name: 'Deshacer' }).boundingBox())!;
  const dismiss = (await notice.getByRole('button', { name: 'Cerrar aviso' }).boundingBox())!;
  expect(dismiss.x).toBeGreaterThan(action.x + action.width - 1);
  expect(box.x + box.width - (dismiss.x + dismiss.width)).toBeLessThanOrEqual(12);
  expect(Math.abs(centre(dismiss) - centre(action))).toBeLessThanOrEqual(1);
});

test('a notice without actions keeps its height', async ({ mount, page }) => {
  await mount(<NoticeActions />);
  const notice = page.getByTestId('no-actions');
  const line = await firstLine(notice);
  expect((await notice.boundingBox())!.height).toBeCloseTo(line.height + 16 + 2, 0);
});

test('under 640px the actions wrap under the text without overlap', async ({ mount, page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await mount(<NoticeActions width={390} />);
  for (const id of ['sm-one-line', 'md-one-line', 'md-title-body', 'sm-dismiss', 'md-two-actions']) {
    const notice = page.getByTestId(id);
    const box = (await notice.boundingBox())!;
    const text = (await notice.locator('.pr-notice__body').boundingBox())!;
    const button = (await notice.locator('.pr-notice__actions').getByRole('button').first().boundingBox())!;
    expect(button.y, id).toBeGreaterThanOrEqual(text.y + text.height);
    expect(button.y + button.height, id).toBeLessThanOrEqual(box.y + box.height);
  }
  if (shots) await page.locator('main').screenshot({ path: `${shots}/notice-after-narrow.png` });
});

test('in a narrow container on a wide screen a wrapped action does not touch the text', async ({
  mount,
  page,
}) => {
  await mount(<NoticeActions width={300} />);
  const notice = page.getByTestId('md-two-actions');
  const text = (await notice.locator('.pr-notice__body').boundingBox())!;
  const button = (await notice.getByRole('button').first().boundingBox())!;
  expect(button.y).toBeGreaterThanOrEqual(text.y + text.height - 0.5);
  if (shots) await page.locator('main').screenshot({ path: `${shots}/notice-after-narrow-container.png` });
});

test('before and after screenshots', async ({ mount, page }) => {
  test.skip(!shots, 'only for review');
  const view = await mount(<NoticeActions before />);
  await page.locator('main').screenshot({ path: `${shots}/notice-before-light.png` });
  await view.update(<NoticeActions before dark />);
  await page.locator('main').screenshot({ path: `${shots}/notice-before-dark.png` });
});

test('a multi-line notice with actions is its text plus 14px (md) or 12px (sm) of padding on each side', async ({
  mount,
  page,
}) => {
  await mount(<NoticeActions />);
  for (const [id, padding] of [
    ['md-title-body', 14],
    ['sm-title-body', 12],
  ] as const) {
    const notice = page.getByTestId(id);
    const box = (await notice.boundingBox())!;
    const body = (await notice.locator('.pr-notice__body').boundingBox())!;
    // 2.11 had 12px (md) and 8px (sm): +4px and +8px in total.
    expect(box.height, id).toBeCloseTo(body.height + 2 * padding + 2, 0);
    const line = await firstLine(notice);
    const button = (await notice.getByRole('button').boundingBox())!;
    expect(Math.abs(centre(button) - centre(line)), id).toBeLessThanOrEqual(1);
  }
});

test('a 48px action in a one-line notice grows the notice and stays clear of the border', async ({
  mount,
  page,
}) => {
  await mount(<NoticeActions />);
  const notice = page.getByTestId('md-lg-button');
  const box = (await notice.boundingBox())!;
  const button = (await notice.getByRole('button').boundingBox())!;
  expect(button.height).toBe(48);
  expect(box.height).toBeGreaterThanOrEqual(48 + 2 + 2 * 3);
  expect(button.y - box.y).toBeGreaterThanOrEqual(3);
  expect(box.y + box.height - (button.y + button.height)).toBeGreaterThanOrEqual(3);
});
