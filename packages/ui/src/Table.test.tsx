import { createRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { TableRoot } from './TablePrimitives';
import {
  DataTable,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableEmpty,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
  TableSortHead,
  type TableColumn,
} from './Table';

interface Row extends Record<string, unknown> {
  id: string;
  name: string;
  total: number;
}

const rows: Row[] = [
  { id: 'a', name: 'Ana', total: 10 },
  { id: 'b', name: 'Beto', total: 20 },
];

const columns: TableColumn<Row>[] = [
  { key: 'name', header: 'Nombre' },
  { key: 'total', header: 'Total', align: 'end' },
];

describe('Table', () => {
  it('reads a cell out of the row when the column has no render', () => {
    render(<Table columns={columns} rows={rows} />);
    expect(screen.getByText('Ana')).toBeTruthy();
    expect(screen.getByText('20')).toBeTruthy();
  });

  it('names its columns as headers, so a screen reader can say which cell is which', () => {
    render(<Table columns={columns} rows={rows} />);
    const th = screen.getByText('Nombre').closest('th');
    expect(th?.getAttribute('scope')).toBe('col');
  });

  it('keeps the column headers above the empty state', () => {
    const { container } = render(<Table columns={columns} rows={[]} empty="Sin facturas" />);
    expect(screen.getByText('Sin facturas')).toBeTruthy();
    expect(container.querySelectorAll('thead th')).toHaveLength(columns.length);
    // The empty state is a block after the table, not a cell: a cell would center
    // on the width of a wide table.
    expect(container.querySelector('tbody td')).toBeNull();
    const block = container.querySelector('.pr-table__scroll > .pr-table__empty-block');
    expect(block?.textContent).toBe('Sin facturas');
    expect(block?.previousElementSibling?.tagName).toBe('TABLE');
  });

  it('renders no empty node for null or a boolean, and the default for undefined', () => {
    for (const empty of [null, false, true]) {
      const { container, unmount } = render(<Table columns={columns} rows={[]} empty={empty} />);
      expect(container.querySelector('.pr-table__empty-block')).toBeNull();
      expect(container.querySelectorAll('thead th')).toHaveLength(columns.length);
      unmount();
    }
    const { container } = render(<Table columns={columns} rows={[]} empty={undefined} />);
    expect(container.querySelector('.pr-table__empty-block')?.textContent).toBe('Sin datos');
  });

  it('keeps the scroll region focusable when the table has no rows', () => {
    const { container } = render(<Table columns={columns} rows={[]} />);
    expect(container.querySelector('.pr-table__scroll')?.getAttribute('tabindex')).toBe('0');
  });

  it('keeps the scroll region focusable when there are rows', () => {
    const { container } = render(<Table columns={columns} rows={rows} />);
    expect(container.querySelector('.pr-table__scroll')?.getAttribute('tabindex')).toBe('0');
  });

  it('TableEmpty with null children renders an empty cell, with none the default text', () => {
    const { unmount } = render(
      <TableRoot>
        <TableBody>
          <TableEmpty colSpan={2}>{null}</TableEmpty>
        </TableBody>
      </TableRoot>,
    );
    expect(screen.queryByText('Sin datos')).toBeNull();
    expect(document.querySelector('td')?.textContent).toBe('');
    unmount();
    render(
      <TableRoot>
        <TableBody>
          <TableEmpty colSpan={2} />
        </TableBody>
      </TableRoot>,
    );
    expect(screen.getByText('Sin datos')).toBeTruthy();
  });

  it('TableEmpty defaults to a «Sin datos» empty state', () => {
    render(
      <TableRoot>
        <TableBody>
          <TableEmpty colSpan={3} />
        </TableBody>
      </TableRoot>,
    );
    expect(screen.getByText('Sin datos')).toBeTruthy();
    expect(document.querySelector('td')?.getAttribute('colspan')).toBe('3');
  });

  describe('stickyHeader', () => {
    it('adds the class with overflow off, for an app-owned scroll box', () => {
      const { container } = render(
        <TableRoot overflow={false} stickyHeader>
          <TableBody />
        </TableRoot>,
      );
      expect(container.querySelector('table')?.className).toContain('pr-table--sticky-header');
    });

    it('still follows maxHeight alone, and can be turned off', () => {
      const { container, rerender } = render(<TableRoot maxHeight={200} />);
      expect(container.querySelector('table')?.className).toContain('pr-table--sticky-header');
      rerender(<TableRoot maxHeight={200} stickyHeader={false} />);
      expect(container.querySelector('table')?.className).not.toContain('pr-table--sticky-header');
      rerender(<TableRoot />);
      expect(container.querySelector('table')?.className).not.toContain('pr-table--sticky-header');
    });
  });

  it('lets the error win over the empty state — an empty list and a failed one are different', () => {
    render(<Table columns={columns} rows={[]} empty="Sin facturas" error={<p>Falló la carga</p>} />);
    expect(screen.getByText('Falló la carga')).toBeTruthy();
    expect(screen.queryByText('Sin facturas')).toBeNull();
  });

  it('announces itself while loading rather than going silent', () => {
    const { container } = render(<Table columns={columns} rows={[]} loading />);
    expect(container.querySelector('[aria-busy="true"]')).toBeTruthy();
    expect(screen.getByRole('status')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });

  describe('a clickable row', () => {
    it('opens on click', async () => {
      const onRowClick = vi.fn();
      render(<Table columns={columns} rows={rows} onRowClick={onRowClick} />);
      await userEvent.click(screen.getByText('Ana'));
      expect(onRowClick).toHaveBeenCalledWith(rows[0]);
    });

    it('leaves clicks on a control inside it alone', async () => {
      // The reason this component is worth having: a delete button in the last
      // column must not also open the row.
      const onRowClick = vi.fn();
      const onDelete = vi.fn();
      render(
        <Table
          columns={[
            ...columns,
            {
              key: 'actions',
              header: 'Acciones',
              render: () => (
                <button type="button" onClick={onDelete}>
                  Borrar
                </button>
              ),
            },
          ]}
          rows={rows}
          onRowClick={onRowClick}
        />,
      );
      await userEvent.click(screen.getAllByRole('button', { name: 'Borrar' })[0]!);
      expect(onDelete).toHaveBeenCalled();
      expect(onRowClick).not.toHaveBeenCalled();
    });

    it('opens on Enter and Space, because a row you can focus you can activate', async () => {
      const onRowClick = vi.fn();
      render(<Table columns={columns} rows={rows} onRowClick={onRowClick} />);
      const row = screen.getByText('Ana').closest('tr')!;
      row.focus();
      await userEvent.keyboard('{Enter}');
      await userEvent.keyboard(' ');
      expect(onRowClick).toHaveBeenCalledTimes(2);
    });

    it('ignores Enter pressed inside a field in the row', async () => {
      const onRowClick = vi.fn();
      render(
        <Table
          columns={[
            {
              key: 'name',
              header: 'Nombre',
              render: () => <input aria-label="Editar nombre" />,
            },
          ]}
          rows={rows}
          onRowClick={onRowClick}
        />,
      );
      await userEvent.click(screen.getAllByLabelText('Editar nombre')[0]!);
      await userEvent.keyboard('{Enter}');
      expect(onRowClick).not.toHaveBeenCalled();
    });

    it('is reachable by keyboard and says what it opens', () => {
      render(
        <Table
          columns={columns}
          rows={rows}
          onRowClick={() => {}}
          getRowAriaLabel={(row) => `Abrir ${row.name}`}
        />,
      );
      const row = screen.getByText('Ana').closest('tr')!;
      expect(row.getAttribute('tabindex')).toBe('0');
      expect(row.getAttribute('aria-label')).toBe('Abrir Ana');
    });

    it('reports focus and pointer preview without taking activation away from the row', () => {
      const onRowClick = vi.fn();
      const onRowFocus = vi.fn();
      const onRowMouseEnter = vi.fn();
      render(
        <Table
          columns={columns}
          rows={rows}
          onRowClick={onRowClick}
          onRowFocus={onRowFocus}
          onRowMouseEnter={onRowMouseEnter}
        />,
      );
      const row = screen.getByText('Ana').closest('tr')!;

      fireEvent.focus(row);
      fireEvent.mouseEnter(row);
      fireEvent.click(row);

      expect(onRowFocus).toHaveBeenCalledWith(rows[0], 0);
      expect(onRowMouseEnter).toHaveBeenCalledWith(rows[0], 0);
      expect(onRowClick).toHaveBeenCalledWith(rows[0]);
    });
  });

  it('does not make a row focusable when there is nothing to open', () => {
    render(<Table columns={columns} rows={rows} />);
    expect(screen.getByText('Ana').closest('tr')!.getAttribute('tabindex')).toBeNull();
  });

  it('keys rows by identity when asked, so sorting does not shuffle the DOM', () => {
    const { container, rerender } = render(
      <Table columns={columns} rows={rows} getRowKey={(row) => row.id} />,
    );
    const first = container.querySelectorAll('tbody tr')[0];
    rerender(<Table columns={columns} rows={[...rows].reverse()} getRowKey={(row) => row.id} />);
    // Ana's row element is reused rather than repainted as Beto.
    expect(container.querySelectorAll('tbody tr')[1]).toBe(first);
  });

  describe('the horizontal scroll region', () => {
    it('is focusable and named even when the first column is not sticky', () => {
      render(<Table columns={columns} rows={rows} label="Facturas" />);
      const region = screen.getByRole('region', { name: 'Facturas' });
      expect(region.getAttribute('tabindex')).toBe('0');
    });

    it('keeps stickiness as a separate layout choice', () => {
      const { container } = render(<Table columns={columns} rows={rows} stickyFirstColumn />);
      expect(container.querySelector('.pr-table--sticky-first')).toBeTruthy();
    });
  });

  describe('a pinned header over a capped body', () => {
    // The alternative this replaces is a header <table> next to a body <table> in a
    // scroll box. It misaligns by the scrollbar width the moment rows overflow,
    // because only the body loses that width — invisible until there is enough data,
    // and invisible anywhere overlay scrollbars hide the gap.
    it('keeps the header in the same table as the body, so they cannot drift', () => {
      const { container } = render(<Table columns={columns} rows={rows} maxHeight={400} />);

      // One table. This is the whole fix: two tables is what breaks.
      expect(container.querySelectorAll('table')).toHaveLength(1);
      const table = container.querySelector('table')!;
      expect(table.querySelector('thead')).toBeTruthy();
      expect(table.querySelector('tbody')).toBeTruthy();
    });

    it('caps the scroll region rather than the table', () => {
      // The cap belongs to the scroll container; on the table it would clip instead
      // of scroll, and the header would leave with the rows.
      const { container } = render(<Table columns={columns} rows={rows} maxHeight={400} />);
      const region = container.querySelector<HTMLElement>('.pr-table__scroll')!;
      expect(region.classList.contains('pr-table__scroll--capped')).toBe(true);
      expect(region.style.maxHeight).toBe('400px');
      expect(container.querySelector<HTMLElement>('table')!.style.maxHeight).toBe('');
    });

    it('takes a CSS length as given', () => {
      const { container } = render(<Table columns={columns} rows={rows} maxHeight="60vh" />);
      expect(container.querySelector<HTMLElement>('.pr-table__scroll')!.style.maxHeight).toBe(
        '60vh',
      );
    });

    it('changes nothing when the height is not capped', () => {
      const { container } = render(<Table columns={columns} rows={rows} />);
      expect(container.querySelector('.pr-table__scroll--capped')).toBeNull();
      expect(container.querySelector('.pr-table--sticky-header')).toBeNull();
      expect(container.querySelector<HTMLElement>('.pr-table__scroll')!.style.maxHeight).toBe('');
    });

    it('composes with a sticky first column', () => {
      const { container } = render(
        <Table columns={columns} rows={rows} maxHeight={300} stickyFirstColumn />,
      );
      const table = container.querySelector('table')!;
      expect(table.classList.contains('pr-table--sticky-header')).toBe(true);
      expect(table.classList.contains('pr-table--sticky-first')).toBe(true);
    });
  });

  it('drops its own surface when bare, for a table already inside a Card', () => {
    const { container } = render(<Table columns={columns} rows={rows} bare />);
    expect(container.querySelector('.pr-table__shell--bare')).toBeTruthy();
  });
});

describe('the compound semantic Table interface', () => {
  it('preserves native semantics, attributes, classes, and refs', () => {
    const tableRef = createRef<HTMLTableElement>();
    const headerRef = createRef<HTMLTableSectionElement>();
    const bodyRef = createRef<HTMLTableSectionElement>();
    const footerRef = createRef<HTMLTableSectionElement>();
    const rowRef = createRef<HTMLTableRowElement>();
    const headRef = createRef<HTMLTableCellElement>();
    const cellRef = createRef<HTMLTableCellElement>();
    const captionRef = createRef<HTMLTableCaptionElement>();

    const { container } = render(
      <Table
        ref={tableRef}
        aria-label="Permisos"
        scrollLabel="Tabla de permisos"
        density="compact"
        className="consumer-table"
        containerClassName="consumer-scroll"
      >
        <TableCaption ref={captionRef} className="consumer-caption">
          Acceso por equipo
        </TableCaption>
        <TableHeader ref={headerRef} className="consumer-header">
          <TableRow ref={rowRef} style={{ opacity: 0.5 }} data-dragging>
            <TableHead ref={headRef} colSpan={2} className="consumer-head">
              Equipo
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody ref={bodyRef}>
          <TableRow>
            <TableCell ref={cellRef} rowSpan={2} className="consumer-cell">
              Operaciones
            </TableCell>
            <TableCell>Editar</TableCell>
          </TableRow>
          <TableRow>
            <TableCell>Consultar</TableCell>
          </TableRow>
        </TableBody>
        <TableFooter ref={footerRef}>
          <TableRow>
            <TableCell colSpan={2}>2 permisos</TableCell>
          </TableRow>
        </TableFooter>
      </Table>,
    );

    expect(screen.getByRole('region', { name: 'Tabla de permisos' })).toBeTruthy();
    expect(screen.getByRole('table', { name: 'Permisos' })).toBe(tableRef.current);
    expect(tableRef.current?.className).toContain('pr-table--compact');
    expect(tableRef.current?.className).toContain('consumer-table');
    expect(container.querySelector('.consumer-scroll')).toBeTruthy();
    expect(headerRef.current?.tagName).toBe('THEAD');
    expect(bodyRef.current?.tagName).toBe('TBODY');
    expect(footerRef.current?.tagName).toBe('TFOOT');
    expect(rowRef.current?.tagName).toBe('TR');
    expect(rowRef.current?.style.opacity).toBe('0.5');
    expect(rowRef.current?.hasAttribute('data-dragging')).toBe(true);
    expect(headRef.current?.scope).toBe('col');
    expect(headRef.current?.colSpan).toBe(2);
    expect(cellRef.current?.rowSpan).toBe(2);
    expect(captionRef.current?.tagName).toBe('CAPTION');
  });

  it('lets apps opt out of the overflow region without losing the native table', () => {
    render(
      <Table overflow={false} aria-label="Tabla simple">
        <TableBody>
          <TableRow>
            <TableCell>Contenido</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );

    expect(screen.queryByRole('region')).toBeNull();
    expect(screen.getByRole('table', { name: 'Tabla simple' })).toBeTruthy();
  });

  it('makes only actionable rows focusable and keyboard-activatable', async () => {
    const user = userEvent.setup();
    const onRowClick = vi.fn();
    const onNestedClick = vi.fn();

    render(
      <Table aria-label="Rutas">
        <TableBody>
          <TableRow aria-label="Abrir ruta Ana" onClick={onRowClick}>
            <TableCell>Ana</TableCell>
            <TableCell>
              <button type="button" onClick={onNestedClick}>Eliminar</button>
            </TableCell>
          </TableRow>
          <TableRow>
            <TableCell>Beto</TableCell>
            <TableCell>Solo lectura</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );

    const interactiveRow = screen.getByRole('row', { name: 'Abrir ruta Ana' });
    const staticRow = screen.getByText('Beto').closest('tr')!;
    expect(interactiveRow.getAttribute('tabindex')).toBe('0');
    expect(interactiveRow.className).toContain('pr-table__row--clickable');
    expect(staticRow.getAttribute('tabindex')).toBeNull();
    expect(staticRow.className).not.toContain('pr-table__row--clickable');

    interactiveRow.focus();
    await user.keyboard('{Enter}');
    await user.keyboard(' ');
    expect(onRowClick).toHaveBeenCalledTimes(2);

    await user.click(screen.getByRole('button', { name: 'Eliminar' }));
    expect(onNestedClick).toHaveBeenCalledTimes(1);
    expect(onRowClick).toHaveBeenCalledTimes(2);
  });

  it('does not activate an aria-disabled interactive row', async () => {
    const user = userEvent.setup();
    const onRowClick = vi.fn();
    render(
      <Table>
        <TableBody>
          <TableRow aria-label="Ruta bloqueada" aria-disabled onClick={onRowClick}>
            <TableCell>Bloqueada</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );

    const row = screen.getByRole('row', { name: 'Ruta bloqueada' });
    await user.click(row);
    row.focus();
    await user.keyboard('{Enter}');
    expect(onRowClick).not.toHaveBeenCalled();
  });

  it('keeps the data-driven renderer available under its explicit name', () => {
    render(<DataTable columns={columns} rows={rows} />);
    expect(screen.getByText('Ana')).toBeTruthy();
  });
});

describe('the row type', () => {
  it('accepts rows typed as an interface', () => {
    // TypeScript does not give interfaces the implicit index signature it gives
    // object type aliases, so row types remain unconstrained.
    interface Driver {
      id: string;
      rfc: string;
    }
    const drivers: Driver[] = [{ id: '1', rfc: 'XAXX010101000' }];
    render(
      <Table<Driver>
        columns={[
          { key: 'rfc', header: 'RFC' },
          { key: 'id', header: 'ID', render: (row) => row.id.toUpperCase() },
        ]}
        rows={drivers}
        getRowKey={(row) => row.id}
      />,
    );
    expect(screen.getByText('XAXX010101000')).toBeTruthy();
  });
});

describe('density', () => {
  it('is compact for a table nested under a summary', () => {
    const { container } = render(<Table columns={columns} rows={rows} density="compact" />);
    expect(container.querySelector('.pr-table--compact')).toBeTruthy();
  });

  it('is not compact by default', () => {
    const { container } = render(<Table columns={columns} rows={rows} />);
    expect(container.querySelector('.pr-table--compact')).toBeNull();
    expect(container.querySelector('.pr-table--ledger')).toBeNull();
  });

  it('is ledger for a full-page operational table', () => {
    const { container } = render(<Table columns={columns} rows={rows} density="ledger" maxHeight={480} />);
    const table = container.querySelector('table');
    expect(table?.classList.contains('pr-table--ledger')).toBe(true);
    expect(table?.classList.contains('pr-table--compact')).toBe(false);
    expect(table?.classList.contains('pr-table--sticky-header')).toBe(true);
  });

  it('marks the selected row with data-state for the selection styles', () => {
    const { container } = render(
      <Table columns={columns} rows={rows} density="ledger" isRowSelected={(_row, index) => index === 1} />,
    );
    const bodyRows = container.querySelectorAll('tbody tr');
    expect(bodyRows[0]?.getAttribute('data-state')).toBeNull();
    expect(bodyRows[1]?.getAttribute('data-state')).toBe('selected');
  });

  it('passes ledger density through the compound table root', () => {
    const { container } = render(
      <TableRoot aria-label="Rutas" density="ledger">
        <tbody>
          <tr>
            <td>1</td>
          </tr>
        </tbody>
      </TableRoot>,
    );
    expect(container.querySelector('table')?.classList.contains('pr-table--ledger')).toBe(true);
  });
});

describe('alignment aliases', () => {
  it('accepts familiar left and right names without changing the semantic classes', () => {
    const { container } = render(
      <Table
        columns={[
          { key: 'name', header: 'Nombre', align: 'left' },
          { key: 'total', header: 'Total', align: 'right' },
        ]}
        rows={rows}
      />,
    );
    const headers = container.querySelectorAll('th');
    const cells = container.querySelectorAll('tbody td');

    expect(headers[0]!.className).toContain('pr-table__cell--start');
    expect(headers[1]!.className).toContain('pr-table__cell--end');
    expect(cells[0]!.className).toContain('pr-table__cell--start');
    expect(cells[1]!.className).toContain('pr-table__cell--end');
  });
});

describe('getRowClassName', () => {
  it('marks a row that is still listed but no longer live', () => {
    // Every table greys out its revoked or expired rows; without this they all
    // need their own <tr>.
    const { container } = render(
      <Table
        columns={columns}
        rows={rows}
        getRowClassName={row => (row.name === 'Beto' ? 'is-revoked' : undefined)}
      />,
    );
    const trs = container.querySelectorAll('tbody tr');
    expect(trs[0]!.className).not.toContain('is-revoked');
    expect(trs[1]!.className).toContain('is-revoked');
    // still a table row, not a replacement for the base class
    expect(trs[1]!.className).toContain('pr-table__row');
  });

  it('aligns compound cells and heads with align and numeric', () => {
    const { container } = render(
      <Table aria-label="n">
        <TableHeader>
          <TableRow>
            <TableHead>Nombre</TableHead>
            <TableHead align="center">Estado</TableHead>
            <TableHead numeric>Monto</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell>A</TableCell>
            <TableCell align="end">B</TableCell>
            <TableCell numeric align="start">
              1,200
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );
    const ths = container.querySelectorAll('th');
    const tds = container.querySelectorAll('td');
    expect(ths[0]!.className).not.toContain('pr-table__cell--');
    expect(ths[1]!.className).toContain('pr-table__cell--center');
    expect(ths[2]!.className).toContain('pr-table__cell--end');
    expect(tds[0]!.className).not.toContain('pr-table__cell--');
    expect(tds[1]!.className).toContain('pr-table__cell--end');
    expect(tds[2]!.className).toContain('pr-table__cell--end');
    expect(tds[2]!.className).not.toContain('pr-table__cell--start');
  });

  it('numeric on a data-driven column end-aligns head and cells', () => {
    const { container } = render(
      <DataTable
        columns={[
          { key: 'n', header: 'N' },
          { key: 'amt', header: 'Monto', numeric: true },
        ]}
        rows={[{ n: 'a', amt: 5 }]}
      />,
    );
    expect(container.querySelectorAll('th')[1]!.className).toContain('pr-table__cell--end');
    expect(container.querySelectorAll('td')[1]!.className).toContain('pr-table__cell--end');
    expect(container.querySelectorAll('td')[0]!.className).toContain('pr-table__cell--start');
  });

  it('passes the native justify and char values through as the align attribute', () => {
    const { container } = render(
      <Table aria-label="n">
        <TableHeader>
          <TableRow>
            <TableHead align="justify">A</TableHead>
            <TableHead align="char">B</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell align="justify">1</TableCell>
            <TableCell align="char">2</TableCell>
            <TableCell align="end">3</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );
    const ths = container.querySelectorAll('th');
    const tds = container.querySelectorAll('td');
    expect(ths[0]!.getAttribute('align')).toBe('justify');
    expect(ths[1]!.getAttribute('align')).toBe('char');
    expect(ths[0]!.className).not.toContain('pr-table__cell--');
    expect(tds[0]!.getAttribute('align')).toBe('justify');
    expect(tds[1]!.getAttribute('align')).toBe('char');
    expect(tds[1]!.className).not.toContain('pr-table__cell--');
    expect(tds[2]!.hasAttribute('align')).toBe(false);
    expect(tds[2]!.className).toContain('pr-table__cell--end');
  });
})

describe('TableRow tone', () => {
  it('adds the subtle class only for tone="subtle"', () => {
    render(
      <Table>
        <TableBody>
          <TableRow tone="subtle" data-testid="total"><TableCell>Total</TableCell></TableRow>
          <TableRow data-testid="plain"><TableCell>Fila</TableCell></TableRow>
        </TableBody>
      </Table>,
    );
    expect(screen.getByTestId('total').className).toBe('pr-table__row pr-table__row--subtle');
    expect(screen.getByTestId('plain').className).toBe('pr-table__row');
  });
});

describe('Table sorting', () => {
  const cols: TableColumn<Row>[] = [
    { key: 'name', header: 'Nombre', sortable: true },
    { key: 'total', header: 'Total', numeric: true, sortable: true, sortDefaultDir: 'desc', headerTooltip: 'Suma con IVA' },
    { key: 'id', header: 'Folio' },
  ];
  const rows: Row[] = [{ id: 'a', name: 'Ana', total: 2 }];

  it('sets aria-sort from the controlled sort and only on sortable headers', () => {
    render(<Table columns={cols} rows={rows} sort={{ key: 'name', dir: 'desc' }} />);
    expect(screen.getByRole('columnheader', { name: /Nombre/ }).getAttribute('aria-sort')).toBe('descending');
    expect(screen.getByRole('columnheader', { name: /Total/ }).getAttribute('aria-sort')).toBe('none');
    expect(screen.getByRole('columnheader', { name: 'Folio' }).hasAttribute('aria-sort')).toBe(false);
  });

  it('cycles default direction, opposite, then none', async () => {
    const user = userEvent.setup();
    const onSortChange = vi.fn();
    const { rerender } = render(<Table columns={cols} rows={rows} sort={null} onSortChange={onSortChange} />);
    await user.click(screen.getByRole('button', { name: 'Nombre' }));
    expect(onSortChange).toHaveBeenLastCalledWith({ key: 'name', dir: 'asc' });
    rerender(<Table columns={cols} rows={rows} sort={{ key: 'name', dir: 'asc' }} onSortChange={onSortChange} />);
    await user.click(screen.getByRole('button', { name: 'Nombre' }));
    expect(onSortChange).toHaveBeenLastCalledWith({ key: 'name', dir: 'desc' });
    rerender(<Table columns={cols} rows={rows} sort={{ key: 'name', dir: 'desc' }} onSortChange={onSortChange} />);
    await user.click(screen.getByRole('button', { name: 'Nombre' }));
    expect(onSortChange).toHaveBeenLastCalledWith(null);
  });

  it('starts a column with sortDefaultDir', async () => {
    const user = userEvent.setup();
    const onSortChange = vi.fn();
    render(<Table columns={cols} rows={rows} onSortChange={onSortChange} />);
    await user.click(screen.getByRole('button', { name: 'Total' }));
    expect(onSortChange).toHaveBeenCalledWith({ key: 'total', dir: 'desc' });
  });

  it('shows the header tooltip hint', () => {
    render(<Table columns={cols} rows={rows} />);
    expect(screen.getByRole('img', { name: 'Más información' })).toBeDefined();
  });

  it('keeps a non-sortable header free of a button', () => {
    render(<Table columns={cols} rows={rows} />);
    expect(screen.queryByRole('button', { name: 'Folio' })).toBeNull();
  });

  it('shows Reintentar in the error state only with onRetry', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    const { rerender } = render(<Table columns={cols} rows={rows} error={<p>Falló</p>} />);
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
    rerender(<Table columns={cols} rows={rows} error={<p>Falló</p>} onRetry={onRetry} />);
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('exports a sort-aware head for custom bodies', async () => {
    const user = userEvent.setup();
    const onSortChange = vi.fn();
    render(
      <Table>
        <TableHeader>
          <TableRow>
            <TableSortHead sortable sortDir="asc" onSortChange={onSortChange}>Zona</TableSortHead>
          </TableRow>
        </TableHeader>
      </Table>,
    );
    expect(screen.getByRole('columnheader').getAttribute('aria-sort')).toBe('ascending');
    await user.click(screen.getByRole('button', { name: 'Zona' }));
    expect(onSortChange).toHaveBeenCalledWith('desc');
  });
});
