import { expect, test } from '@playwright/experimental-ct-react';
import { FieldsWarning } from './fields-warning.story';

type Rgb = [number, number, number];

function parse(color: string): Rgb {
  // color-mix() computes to `color(srgb r g b)` with 0..1 channels; rgb() has 0..255.
  const scale = color.startsWith('color(') ? 255 : 1;
  const nums = color.replace(/^color\(srgb/, '').match(/[\d.]+/g)!.map(Number);
  return [nums[0]! * scale, nums[1]! * scale, nums[2]! * scale];
}

function luminance([r, g, b]: Rgb) {
  const [lr, lg, lb] = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

function contrast(a: Rgb, b: Rgb) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

for (const dark of [false, true]) {
  const mode = dark ? 'dark' : 'light';

  test(`a warning message passes 4.5:1 and the border uses the warning token (${mode})`, async ({
    mount,
    page,
  }) => {
    await mount(<FieldsWarning dark={dark} />);
    const message = page.locator('.pr-field__message--warning').first();
    const [color, background, token, border] = await message.evaluate((node) => {
      let el: HTMLElement | null = node as HTMLElement;
      let bg = 'rgba(0, 0, 0, 0)';
      while (el) {
        bg = getComputedStyle(el).backgroundColor;
        if (bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') break;
        el = el.parentElement;
      }
      const probe = document.createElement('i');
      probe.style.color = 'var(--pr-warning)';
      (node.closest('main') ?? document.body).append(probe);
      const warning = getComputedStyle(probe).color;
      probe.remove();
      const control = node.closest('.pr-field')!.querySelector('.pr-field__control, .pr-select__control')!;
      return [getComputedStyle(node).color, bg, warning, getComputedStyle(control).borderTopColor];
    });
    expect(contrast(parse(color), parse(background))).toBeGreaterThanOrEqual(4.5);
    expect(border).toBe(token);
  });

  test(`a read-only field is tinted, readable and focusable (${mode})`, async ({ mount, page }) => {
    await mount(<FieldsWarning dark={dark} />);
    const editable = page.getByLabel('Editable');
    const readonly = page.getByLabel('Cliente');
    const bg = (loc: typeof editable) =>
      loc.evaluate((node) => getComputedStyle(node.closest('.pr-field__control')!).backgroundColor);
    expect(await bg(readonly)).not.toBe(await bg(editable));
    const [color, back] = (await readonly.evaluate((node) => [
      getComputedStyle(node).color,
      getComputedStyle(node.closest('.pr-field__control')!).backgroundColor,
    ])) as [string, string];
    expect(contrast(parse(color), parse(back))).toBeGreaterThanOrEqual(4.5);
    await readonly.focus();
    await expect(readonly).toBeFocused();
    await expect(readonly.locator('xpath=ancestor::div[contains(@class,"pr-field__control")]')).not.toHaveCSS(
      'box-shadow',
      'none',
    );
  });

  test(`the affix box touches the border and the textarea does not resize (${mode})`, async ({
    mount,
    page,
  }) => {
    await mount(<FieldsWarning dark={dark} />);
    const affix = page.locator('.pr-field__control--affix-box .pr-field__affix');
    const box = await affix.boundingBox();
    const control = await page.locator('.pr-field__control--affix-box').boundingBox();
    expect(Math.abs(box!.x - (control!.x + 1))).toBeLessThanOrEqual(1);
    expect(Math.round(box!.height)).toBeGreaterThanOrEqual(Math.round(control!.height) - 3);
    await expect(page.getByLabel('Notas')).toHaveCSS('resize', 'none');
  });
}
