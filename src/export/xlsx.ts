// Excel: "Every entry, one tab for each kind". Loaded only when he sends data.

import writeXlsxFile, { type Row, type Sheet } from 'write-excel-file/universal';
import type { ExportData } from './data';
import { exportTables } from './tables';

/** Turn "11/27/2026" into a real Excel date, so the column sorts and filters as dates. */
function dateCell(text: string) {
  const [m, d, y] = text.split('/').map(Number);
  return { value: new Date(Date.UTC(y, m - 1, d)), type: Date, format: 'mm/dd/yyyy' } as const;
}

export async function toXlsx(d: ExportData): Promise<Blob> {
  const sheets: Sheet<never>[] = exportTables(d).map((t) => {
    const header: Row = t.columns.map((c) => ({ value: c.header, fontWeight: 'bold', wrap: true }));
    const body: Row[] = t.rows.map((row) =>
      t.columns.map((c) => {
        const v = c.value(row);
        if (c.header === 'Date' && typeof v === 'string') return dateCell(v);
        return v;
      }),
    );
    return {
      sheet: t.name,
      data: [header, ...body],
      columns: t.columns.map((c) => ({ width: c.width })),
      stickyRowsCount: 1,
    };
  });
  return writeXlsxFile(sheets).toBlob();
}
