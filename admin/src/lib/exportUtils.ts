import { localDateYmd } from './sanitize';

/** Shared CSV / Excel export helpers for admin tables. */

export type Cell = string | number | null | undefined;

export function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function neutralizeFormula(raw: string): string {
  // Defend against CSV / SpreadsheetML formula injection even when prefixed with whitespace or tabs
  return /^[\s\t\r]*[=+\-@]/.test(raw) ? `'${raw}` : raw;
}

function csvCell(cell: Cell): string {
  let s = neutralizeFormula(String(cell ?? ''));
  s = s.replace(/"/g, '""');
  return /[",\n\r]/.test(s) ? `"${s}"` : s;
}

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function xmlCell(cell: Cell): string {
  const isNum = typeof cell === 'number' && Number.isFinite(cell);
  const text = isNum ? String(cell) : escapeXml(neutralizeFormula(String(cell ?? '')));
  return `<Cell><Data ss:Type="${isNum ? 'Number' : 'String'}">${text}</Data></Cell>`;
}

export function exportTable(
  format: 'csv' | 'excel',
  baseName: string,
  sheetName: string,
  headers: string[],
  rows: Cell[][]
) {
  const date = localDateYmd();
  if (format === 'csv') {
    // BOM so Excel shows ₹ and Hindi names correctly
    const csv = '\uFEFF' + [headers, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
    triggerDownload(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), `${baseName}-${date}.csv`);
  } else {
    const safeSheet = escapeXml(String(sheetName || 'Export').replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Export');
    const xmlRows = [headers, ...rows].map((r) => `<Row>${r.map(xmlCell).join('')}</Row>`).join('');
    const xml = `<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="${safeSheet}"><Table>${xmlRows}</Table></Worksheet></Workbook>`;
    triggerDownload(new Blob([xml], { type: 'application/vnd.ms-excel' }), `${baseName}-${date}.xls`);
  }
}

export function formatINR(n: number): string {
  return `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
}

export function formatDate(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function daysAgo(iso?: string): number {
  if (!iso) return Infinity;
  const t = new Date(iso).getTime();
  if (isNaN(t)) return Infinity;
  return (Date.now() - t) / (1000 * 60 * 60 * 24);
}
