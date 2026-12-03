import { expect, test } from '@playwright/experimental-ct-react';
import { PropsShot } from './props-shots.story';

/** Set UI_GAPS2_SHOTS to a folder to save the review screenshots. */
const shots = process.env.UI_GAPS2_SHOTS;
const pad = { x: 0, y: 0 } as const;
void pad;

for (const dark of [false, true]) {
  const mode = dark ? 'dark' : 'light';
  const shoot = async (page: import('@playwright/test').Page, name: string) => {
    if (shots) await page.getByTestId('shot').screenshot({ path: `${shots}/props-${name}-${mode}.png` });
  };

  test(`FilterChipRow invalid (${mode})`, async ({ mount, page }) => {
    await mount(<PropsShot item="chips-invalid" dark={dark} />);
    await expect(page.getByRole('group', { name: 'Estado' })).toBeVisible();
    await shoot(page, 'filterchiprow-invalid');
  });

  test(`TableRow subtle differs from a normal row and holds on hover (${mode})`, async ({ mount, page }) => {
    await mount(<PropsShot item="subtle-row" dark={dark} />);
    const bg = (sel: ReturnType<typeof page.locator>) =>
      sel.evaluate((node) => getComputedStyle(node).backgroundColor);
    const normal = page.locator('tbody tr').first().locator('td').first();
    const row = page.getByTestId('subtle-row');
    const subtle = row.locator('td').first();
    const before = await bg(subtle);
    expect(before).not.toBe(await bg(normal));
    await shoot(page, 'tablerow-subtle');
    await row.hover();
    expect(await bg(subtle)).toBe(before);
    await shoot(page, 'tablerow-subtle-hover');
  });

  test(`TableRow subtle differs from a normal row under a sticky first column (${mode})`, async ({ mount, page }) => {
    await mount(<PropsShot item="subtle-sticky" dark={dark} />);
    const bg = (sel: ReturnType<typeof page.locator>) =>
      sel.evaluate((node) => getComputedStyle(node).backgroundColor);
    const normal = await bg(page.locator('tbody tr').first().locator('td').first());
    const subtle = await bg(page.getByTestId('subtle-row').locator('td').first());
    expect(subtle).not.toBe(normal);
    expect(subtle).not.toBe('rgba(0, 0, 0, 0)');
    await shoot(page, 'tablerow-subtle-sticky');
  });

  for (const sticky of [false, true]) {
    test(`TableRow subtle keeps its fill on an even and an odd ledger row${sticky ? ', sticky first column' : ''} (${mode})`, async ({
      mount,
      page,
    }) => {
      await mount(<PropsShot item={sticky ? 'subtle-ledger-sticky' : 'subtle-ledger'} dark={dark} />);
      for (const cell of ['td:first-child', 'td:last-child']) {
        const bg = async (n: number) =>
          page.getByTestId(`ledger-${n}`).locator(cell).evaluate((node) => getComputedStyle(node).backgroundColor);
        const [r1, r2, r3, r4, r5, r6] = [await bg(1), await bg(2), await bg(3), await bg(4), await bg(5), await bg(6)];
        // Even subtle (2) and odd subtle (5) share one fill, unlike the plain, striped and neighbouring rows.
        expect(r2, cell).toBe(r5);
        for (const other of [r1, r3, r4, r6]) expect(r2, cell).not.toBe(other);
        expect(r4, cell).not.toBe(r3);
      }
    });
  }

  test(`TableFrame without a header vs with a title (${mode})`, async ({ mount, page }) => {
    await mount(<PropsShot item="frames" dark={dark} />);
    await shoot(page, 'tableframe-headerless-vs-titled');
  });

  for (const [width, name] of [[1280, '1280'], [360, '360']] as const) {
    test(`StatTile truncated label in a 4-column grid at ${name}px (${mode})`, async ({ mount, page }) => {
      await page.setViewportSize({ width, height: 800 });
      await mount(<PropsShot item="stat-truncate" dark={dark} width={width} />);
      await shoot(page, `stattile-truncate-${name}`);
    });
  }

  test(`IconButton iconSize centred in every size (${mode})`, async ({ mount, page }) => {
    await mount(<PropsShot item="icon-button-sizes" dark={dark} />);
    const offsets = await page.locator('button').evaluateAll((nodes) =>
      nodes.map((node) => {
        const b = node.getBoundingClientRect();
        const s = node.querySelector('svg')!.getBoundingClientRect();
        return {
          size: Math.round(s.width),
          dx: Math.abs(b.x + b.width / 2 - (s.x + s.width / 2)),
          dy: Math.abs(b.y + b.height / 2 - (s.y + s.height / 2)),
        };
      }),
    );
    expect(offsets.map((o) => o.size)).toEqual([14, 16, 18, 20, 14, 16, 18, 20, 14, 16, 18, 20]);
    for (const o of offsets) {
      expect(o.dx).toBeLessThanOrEqual(0.5);
      expect(o.dy).toBeLessThanOrEqual(0.5);
    }
    await shoot(page, 'iconbutton-iconsize');
  });

  test(`EmptyState titleAs h3 (${mode})`, async ({ mount, page }) => {
    await mount(<PropsShot item="empty-title-as" dark={dark} />);
    await expect(page.getByRole('heading', { level: 3, name: 'Sin rutas para este filtro' })).toBeVisible();
    await shoot(page, 'emptystate-title-as');
  });
}
