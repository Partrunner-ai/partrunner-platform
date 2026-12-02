import { expect, test } from '@playwright/experimental-ct-react';
import { ButtonTone } from './button-tone.story';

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

  test(`tone text passes 4.5:1 and outline border uses the token (${mode})`, async ({ mount, page }) => {
    await mount(<ButtonTone dark={dark} />);
    const bg = await page.locator('main').evaluate((node) => getComputedStyle(node).backgroundColor);
    for (const [name, token, outline] of [
      ['Rechazar', '--pr-danger', true],
      ['Reactivar', '--pr-success', true],
      ['Desactivar', '--pr-danger', false],
      ['Activar', '--pr-success', false],
    ] as const) {
      const [color, border, expected] = await page.getByRole('button', { name, exact: true }).evaluate((node, t) => {
        const probe = document.createElement('i');
        probe.style.color = `var(${t})`;
        (node.closest('main') ?? document.body).append(probe);
        const value = getComputedStyle(probe).color;
        probe.remove();
        const style = getComputedStyle(node);
        return [style.color, style.borderTopColor, value];
      }, token);
      expect(contrast(parse(color), parse(bg)), name).toBeGreaterThanOrEqual(4.5);
      if (outline) expect(border, name).toBe(expected);
    }
  });

  test(`the default element icon size is 16px (14px on xs) and the app size wins (${mode})`, async ({ mount, page }) => {
    await mount(<ButtonTone dark={dark} />);
    const size = (name: string) =>
      page
        .getByRole(name === 'Enlace' ? 'link' : 'button', { name, exact: true })
        .locator('svg')
        .evaluate((node) => {
          const style = getComputedStyle(node);
          return [parseFloat(style.width), parseFloat(style.height)];
        });
    expect(await size('Sin tamaño')).toEqual([16, 16]);
    expect(await size('Clase de la app')).toEqual([20, 20]);
    expect(await size('XS')).toEqual([14, 14]);
    expect(await size('Clase h w')).toEqual([20, 20]);
    expect(await size('Clase propia (carga después)')).toEqual([20, 20]);
    expect(await size('Hijo')).toEqual([24, 24]);
    expect(await size('Borrar')).toEqual([24, 24]);
    expect(await size('Enlace')).toEqual([24, 24]);
    expect(await size('Prop size')).toEqual([20, 20]);
  });
}

test('align start puts the label at the start', async ({ mount, page }) => {
  await mount(<ButtonTone />);
  const justify = await page
    .getByRole('button', { name: 'Alineado al inicio' })
    .evaluate((node) => getComputedStyle(node).justifyContent);
  expect(justify).toMatch(/flex-start|start/);
});
