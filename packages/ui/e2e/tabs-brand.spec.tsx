import { expect, test } from '@playwright/experimental-ct-react';
import { TabsBrand, TabsDefaultIcon } from './tabs-brand.story';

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

/** Set UI_GAPS2_SHOTS to a folder to save the screenshots used in review. */
const shots = process.env.UI_GAPS2_SHOTS;

for (const dark of [false, true]) {
  const mode = dark ? 'dark' : 'light';

  test(`brand tab text passes 4.5:1, active on every gradient stop (${mode})`, async ({
    mount,
    page,
  }) => {
    await mount(<TabsBrand dark={dark} />);
    for (const name of ['Vista de proyecciones', 'Vista de líneas']) {
      const list = page.getByRole('tablist', { name, exact: true });
      const listBg = await list.evaluate((node) => getComputedStyle(node).backgroundColor);
      const active = list.locator('[role="tab"][aria-selected="true"]');
      const [activeColor, stops] = await active.evaluate((node) => {
        const probe = (token: string) => {
          const el = document.createElement('i');
          el.style.color = `var(${token})`;
          node.append(el);
          const value = getComputedStyle(el).color;
          el.remove();
          return value;
        };
        return [
          getComputedStyle(node).color,
          ['--pr-accent-soft', '--pr-accent', '--pr-accent-strong'].map(probe),
        ] as const;
      });
      for (const stop of stops) {
        expect(contrast(parse(activeColor), parse(stop)), `${name} active`).toBeGreaterThanOrEqual(4.5);
      }
      const inactive = list.locator('[role="tab"][aria-selected="false"]').first();
      const inactiveColor = await inactive.evaluate((node) => getComputedStyle(node).color);
      expect(contrast(parse(inactiveColor), parse(listBg)), `${name} inactive`).toBeGreaterThanOrEqual(4.5);
    }
  });

  test(`md and compact brand tabs: sizes, icons, focus ring and screenshots (${mode})`, async ({
    mount,
    page,
  }) => {
    await mount(<TabsBrand dark={dark} />);
    const md = page.getByRole('tablist', { name: 'Vista de proyecciones', exact: true });
    const compact = page.getByRole('tablist', { name: 'Vista de líneas', exact: true });
    const segmentedCompact = page.getByRole('radiogroup', { name: 'Vista de líneas (segmented)' });

    expect((await md.boundingBox())!.height).toBe(48);
    expect((await md.getByRole('tab').first().boundingBox())!.height).toBe(40);
    expect((await compact.boundingBox())!.height).toBe(40);
    expect((await compact.getByRole('tab').first().boundingBox())!.height).toBe(32);
    expect((await compact.boundingBox())!.height).toBe((await segmentedCompact.boundingBox())!.height);

    const iconBox = (tab: import('@playwright/test').Locator) =>
      tab.locator('svg').evaluate((node) => {
        const icon = node.getBoundingClientRect();
        const tabBox = node.parentElement!.getBoundingClientRect();
        return {
          size: [icon.width, icon.height],
          offset: Math.abs(icon.top + icon.height / 2 - (tabBox.top + tabBox.height / 2)),
        };
      });
    const mdIcon = await iconBox(md.getByRole('tab').first());
    expect(mdIcon.size).toEqual([16, 16]);
    expect(mdIcon.offset).toBeLessThanOrEqual(0.5);
    const compactIcon = await iconBox(compact.getByRole('tab').first());
    expect(compactIcon.size).toEqual([14, 14]);
    expect(compactIcon.offset).toBeLessThanOrEqual(0.5);

    if (shots) {
      await page.locator('main').screenshot({ path: `${shots}/tabs-brand-${mode}.png` });
    }

    // Keyboard: focus the active compact tab and move; the ring is the ink ring.
    await compact.getByRole('tab', { name: 'Tarjetas por CEDIS' }).focus();
    await page.keyboard.press('ArrowRight');
    const next = compact.getByRole('tab', { name: 'Línea de tiempo' });
    await expect(next).toHaveAttribute('aria-selected', 'true');
    await expect(next).toBeFocused();
    await expect
      .poll(() => next.evaluate((node) => getComputedStyle(node).boxShadow))
      .toContain('0px 0px 0px 4px');
    if (shots) {
      await page.getByTestId('pair-compact').screenshot({ path: `${shots}/tabs-brand-focus-${mode}.png` });
    }
  });
}

test('the brand tabs scroll inside their own box in a narrow column', async ({
  mount,
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await mount(<TabsBrand width={390} />);
  const md = page.getByRole('tablist', { name: 'Vista de proyecciones', exact: true });
  const box = (await md.boundingBox())!;
  expect(box.width).toBeLessThanOrEqual(390 - 48);
  // The list scrolls inside its own box: the last tab is reachable, the page does not widen.
  expect(await md.evaluate((node) => node.scrollWidth > node.clientWidth)).toBe(true);
  const main = (await page.locator('main').boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(main.x + main.width - 24);
  if (shots) await page.locator('main').screenshot({ path: `${shots}/tabs-brand-narrow.png` });
});

test('reduced motion turns the tab transition off', async ({ mount, page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mount(<TabsBrand />);
  const duration = await page
    .getByRole('tablist', { name: 'Vista de proyecciones', exact: true })
    .getByRole('tab')
    .first()
    .evaluate((node) => getComputedStyle(node).transitionDuration);
  expect(duration.split(',').every((part) => parseFloat(part) === 0)).toBe(true);
});

test('a bare 24x24 icon in a default or line tab keeps its size', async ({ mount, page }) => {
  await mount(<TabsDefaultIcon />);
  for (const name of ['Predeterminado', 'Línea']) {
    const icon = page.getByRole('tablist', { name }).locator('svg').first();
    const box = (await icon.boundingBox())!;
    expect([box.width, box.height], name).toEqual([24, 24]);
  }
});
