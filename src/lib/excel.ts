// Excel exports, styled like the app: navy headers, gold accents, cream rows.
// exceljs is large, so pages load it only when someone exports
// (see downloadWorkbook); the builder takes it as an argument.

import type { Cell, CellValue, Fill, Workbook, Worksheet } from 'exceljs';
import { buildPledgeRows, currency, daysUntil, displayPhone, eatDay, eventDateTime, longDate, todayISO, type PledgeRow, type PledgeStatus } from './format';
import { translate, type Lang, type TKey } from './i18n';
import type { OperatorState } from './types';

type ExcelModule = typeof import('exceljs');
export type ExportKind = 'full' | 'pledges';

const C = {
  navy: 'FF13233F',
  gold: 'FFC9A66B',
  goldText: 'FF8A6A35',
  cream: 'FFF7F1E8',
  creamDim: 'FFE9DFCF',
  paper: 'FFFFFDF9',
  line: 'FFDCCDB4',
  ink: 'FF15264A',
  muted: 'FF5A6478',
  danger: 'FF8A3A30',
  white: 'FFFFFFFF',
  received: 'FF1F3A66',
  spent: 'FFB8945A',
  // Data bars: the app's lighter bar tones, so the % stays readable on top.
  barBlue: 'FF8EA3BF',
  barGold: 'FFE2C48F',
};

// The app's status pills: [background, text].
const PILL: Record<string, [string, string]> = {
  blue: ['FFDDE5F0', 'FF1F3A66'],
  gold: ['FFF1E4CC', 'FF6E5118'],
  grey: ['FFE9E3D8', 'FF4F5566'],
  green: ['FFDCEBE1', 'FF2F5D45'],
  red: ['FFF3E0DC', 'FF8A3A30'],
};
const STATUS_TONE: Record<PledgeStatus, string> = {
  paid: 'blue', overpaid: 'blue', partly: 'gold', not_paid: 'grey', no_pledge: 'green', empty: 'grey',
};

const SERIF = 'Georgia';
const SANS = 'Calibri';
const FMT = { money: '#,##0;[Red]-#,##0', int: '0', pct: '0%', date: 'd mmm yyyy' };

const solid = (argb: string): Fill => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });

/** 'YYYY-MM-DD' (or a timestamp) as a date Excel shows without a time shift. */
function excelDate(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

const ratio = (part: number, whole: number) => (whole > 0 ? part / whole : null);
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

interface Ctx {
  lang: Lang;
  t: (key: TKey, vars?: Record<string, string | number>) => string;
  op: OperatorState;
  rows: PledgeRow[];
  opName: (id: string | null) => string;
  catName: (id: string) => string;
  exported: string;
}

// ---------------------------------------------------------------- building blocks

type Kind = 'text' | 'wrap' | 'money' | 'int' | 'pct' | 'date' | 'pill';
type Total = 'sum' | ((col: (i: number) => string, row: number, first: number, last: number) => CellValue);

interface Col {
  header: string;
  width: number;
  kind?: Kind;
  total?: Total;
  /** Data bar colour for a 'pct' column (0 to 100%). */
  bar?: string;
}

/** A value with the pill colours it should be shown in. */
interface Pill { text: string; tone: string }
type Value = CellValue | Pill;
const isPill = (v: unknown): v is Pill => typeof v === 'object' && v !== null && 'tone' in v && 'text' in v;

function newSheet(wb: Workbook, name: string, tab: string, frozen: number): Worksheet {
  return wb.addWorksheet(name, {
    properties: { tabColor: { argb: tab }, defaultRowHeight: 18 },
    views: [frozen > 0 ? { state: 'frozen', ySplit: frozen, showGridLines: false } : { showGridLines: false }],
    pageSetup: {
      paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0,
      margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
    },
    headerFooter: { oddFooter: '&L&8&A&R&8&P / &N' },
  });
}

/** Navy title band, subtitle and a gold rule: rows 1 to 3. */
function banner(ws: Worksheet, ncols: number, title: string, sub: string) {
  ws.mergeCells(1, 1, 1, ncols);
  const a = ws.getCell(1, 1);
  a.value = title;
  a.font = { name: SERIF, size: 18, bold: true, color: { argb: C.gold } };
  a.alignment = { vertical: 'middle', indent: 1 };
  ws.getRow(1).height = 38;
  ws.mergeCells(2, 1, 2, ncols);
  const b = ws.getCell(2, 1);
  b.value = sub;
  b.font = { name: SANS, size: 10, italic: true, color: { argb: C.cream } };
  b.alignment = { vertical: 'top', indent: 1, wrapText: true };
  ws.getRow(2).height = 22;
  for (let c = 1; c <= ncols; c++) {
    ws.getCell(1, c).fill = solid(C.navy);
    ws.getCell(2, c).fill = solid(C.navy);
    ws.getCell(3, c).fill = solid(C.gold);
  }
  ws.getRow(3).height = 4;
}

/** A serif section heading with a gold underline. */
function section(ws: Worksheet, r: number, c0: number, ncols: number, text: string) {
  ws.mergeCells(r, c0, r, c0 + ncols - 1);
  const cell = ws.getCell(r, c0);
  cell.value = text;
  cell.font = { name: SERIF, size: 13, bold: true, color: { argb: C.navy } };
  cell.alignment = { vertical: 'bottom' };
  for (let c = c0; c < c0 + ncols; c++) ws.getCell(r, c).border = { bottom: { style: 'medium', color: { argb: C.gold } } };
  ws.getRow(r).height = 26;
}

function styleValue(cell: Cell, kind: Kind) {
  switch (kind) {
    case 'money': cell.numFmt = FMT.money; cell.alignment = { horizontal: 'right', vertical: 'middle', indent: 1 }; break;
    case 'int': cell.numFmt = FMT.int; cell.alignment = { horizontal: 'center', vertical: 'middle' }; break;
    case 'pct': cell.numFmt = FMT.pct; cell.alignment = { horizontal: 'right', vertical: 'middle', indent: 1 }; break;
    case 'date': cell.numFmt = FMT.date; cell.alignment = { horizontal: 'center', vertical: 'middle' }; break;
    case 'pill': cell.alignment = { horizontal: 'center', vertical: 'middle' }; break;
    case 'wrap': cell.alignment = { vertical: 'middle', wrapText: true, indent: 1 }; break;
    default: cell.alignment = { vertical: 'middle', indent: 1 };
  }
}

let cfPriority = 1;

/**
 * A banded table with a navy header and an optional totals row.
 * Returns the next free row.
 */
function table(ws: Worksheet, r0: number, c0: number, cols: Col[], data: Value[][], opts: {
  totalLabel?: string; empty?: string; widths?: boolean; filter?: boolean; muted?: (i: number) => boolean;
} = {}): number {
  const letter = (i: number) => ws.getColumn(c0 + i).letter;
  if (opts.widths !== false) cols.forEach((col, i) => { ws.getColumn(c0 + i).width = col.width; });

  const head = ws.getRow(r0);
  head.height = 30;
  cols.forEach((col, i) => {
    const cell = head.getCell(c0 + i);
    cell.value = col.header;
    cell.fill = solid(C.navy);
    cell.font = { name: SANS, size: 10.5, bold: true, color: { argb: C.white } };
    const horizontal = col.kind === 'money' || col.kind === 'pct' ? 'right' : col.kind && col.kind !== 'text' && col.kind !== 'wrap' ? 'center' : 'left';
    cell.alignment = { vertical: 'middle', wrapText: true, horizontal, indent: horizontal === 'center' ? 0 : 1 };
    cell.border = { bottom: { style: 'medium', color: { argb: C.gold } } };
  });

  const first = r0 + 1;
  if (data.length === 0) {
    ws.mergeCells(first, c0, first, c0 + cols.length - 1);
    const cell = ws.getCell(first, c0);
    cell.value = opts.empty ?? '';
    cell.font = { name: SANS, size: 10, italic: true, color: { argb: C.muted } };
    cell.fill = solid(C.paper);
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    return first + 1;
  }

  data.forEach((values, i) => {
    const r = first + i;
    const band = i % 2 === 0 ? C.paper : C.cream;
    const dim = opts.muted?.(i) ?? false;
    cols.forEach((col, j) => {
      const cell = ws.getCell(r, c0 + j);
      const v = values[j];
      const kind = col.kind ?? 'text';
      styleValue(cell, kind);
      cell.border = { bottom: { style: 'thin', color: { argb: C.line } } };
      if (isPill(v)) {
        const [bg, fg] = PILL[v.tone] ?? PILL.grey;
        cell.value = v.text;
        cell.fill = solid(bg);
        cell.font = { name: SANS, size: 10, bold: true, color: { argb: fg } };
      } else {
        cell.value = v ?? null;
        cell.fill = solid(band);
        cell.font = { name: SANS, size: 10.5, color: { argb: dim ? C.muted : C.ink } };
      }
    });
  });
  const last = first + data.length - 1;

  cols.forEach((col, j) => {
    if (col.kind !== 'pct' || !col.bar) return;
    const ref = `${letter(j)}${first}:${letter(j)}${last}`;
    ws.addConditionalFormatting({
      ref,
      rules: [{
        type: 'dataBar', priority: cfPriority++, gradient: false, border: false,
        cfvo: [{ type: 'num', value: 0 }, { type: 'num', value: 1 }],
        color: { argb: col.bar },
      } as never],
    });
  });

  let next = last + 1;
  if (opts.totalLabel !== undefined) {
    const r = next;
    cols.forEach((col, j) => {
      const cell = ws.getCell(r, c0 + j);
      styleValue(cell, col.kind ?? 'text');
      cell.fill = solid(C.creamDim);
      cell.font = { name: SANS, size: 10.5, bold: true, color: { argb: C.navy } };
      cell.border = {
        top: { style: 'medium', color: { argb: C.gold } },
        bottom: { style: 'double', color: { argb: C.gold } },
      };
      if (j === 0) cell.value = opts.totalLabel!;
      else if (col.total === 'sum') {
        const result = sum(data.map((row) => (typeof row[j] === 'number' ? (row[j] as number) : 0)));
        cell.value = { formula: `SUM(${letter(j)}${first}:${letter(j)}${last})`, result };
      } else if (col.total) {
        cell.value = col.total(letter, r, first, last);
      }
    });
    ws.getRow(r).height = 22;
    next = r + 1;
  }

  if (opts.filter) ws.autoFilter = { from: { row: r0, column: c0 }, to: { row: last, column: c0 + cols.length - 1 } };
  return next;
}

/** A totals-row percentage (column num ÷ column den) as a live formula. */
function withRatio(den: number, num: number, values: number[][]): Total {
  const n = sum(values.map((v) => v[num]));
  const d = sum(values.map((v) => v[den]));
  return (col, row) => ({
    formula: `IF(${col(den)}${row}=0,"",${col(num)}${row}/${col(den)}${row})`,
    result: d > 0 ? n / d : '',
  });
}

// ---------------------------------------------------------------- sheets

function sheetTitle(x: Ctx, key: TKey) {
  return `${x.op.settings.couple_names} · ${x.t(key)}`;
}

function money(label: string) {
  return `${label} (${currency()})`;
}

function pledgesSheet(wb: Workbook, x: Ctx) {
  const { t } = x;
  const ws = newSheet(wb, t('xl.sheet_pledges'), C.received, 4);
  const cols: Col[] = [
    { header: t('common.name'), width: 28 },
    { header: t('common.phone'), width: 18 },
    { header: t('common.side'), width: 15 },
    { header: t('pledges.group'), width: 15 },
    { header: t('pledges.follow_up'), width: 16 },
    { header: money(t('pledges.pledged')), width: 15, kind: 'money', total: 'sum' },
    { header: money(t('pledges.received')), width: 15, kind: 'money', total: 'sum' },
    { header: money(t('pledges.balance')), width: 15, kind: 'money', total: 'sum' },
    { header: money(t('pledges.extra')), width: 13, kind: 'money', total: 'sum' },
    { header: t('xl.status'), width: 18, kind: 'pill' },
    { header: t('xl.paid_pct'), width: 11, kind: 'pct', bar: C.barBlue },
    { header: t('xl.payments_n'), width: 11, kind: 'int', total: 'sum' },
    { header: t('xl.last_payment'), width: 14, kind: 'date' },
    { header: t('pledges.last_reminder'), width: 14, kind: 'date' },
    { header: t('common.note'), width: 32, kind: 'wrap' },
  ];
  const rows = [...x.rows].sort((a, b) => a.name.localeCompare(b.name));
  const nums = rows.map((r) => [0, 0, 0, 0, 0, r.pledged, r.received]);
  cols[10].total = withRatio(5, 6, nums);
  const data: Value[][] = rows.map((r) => {
    const last = r.payments.reduce<string | null>((m, p) => (!m || p.paid_on > m ? p.paid_on : m), null);
    return [
      r.name, r.phone ? displayPhone(r.phone) : '', t(`side.${r.side}`), r.group_name, (r.follow_up ?? []).join(' / '),
      r.pledged, r.received, r.balance, Math.max(0, r.received - r.pledged),
      { text: t(`pstatus.${r.status}`), tone: STATUS_TONE[r.status] },
      r.pledged > 0 ? r.received / r.pledged : null,
      r.payments.length, excelDate(last), excelDate(r.last_reminded_at ? eatDay(r.last_reminded_at) : null), r.note,
    ];
  });
  banner(ws, cols.length, sheetTitle(x, 'xl.sheet_pledges'), x.exported);
  table(ws, 4, 1, cols, data, { totalLabel: t('xl.total'), empty: t('pledges.empty'), filter: true });
  ws.pageSetup.printTitlesRow = '4:4';
}

function collectionsSheet(wb: Workbook, x: Ctx) {
  const { t } = x;
  const ws = newSheet(wb, t('xl.sheet_collections'), C.gold, 4);
  const byId = new Map(x.rows.map((r) => [r.id, r]));
  const cols: Col[] = [
    { header: t('common.date'), width: 14, kind: 'date' },
    { header: t('pledges.contributor'), width: 28 },
    { header: t('pledges.group'), width: 15 },
    { header: money(t('common.amount').replace(/\s*\([A-Z]{3}\)/, '')), width: 15, kind: 'money', total: 'sum' },
    { header: t('common.method'), width: 20 },
    { header: t('pledges.reference'), width: 20 },
    { header: t('common.recorded_by'), width: 18 },
    { header: t('common.note'), width: 32, kind: 'wrap' },
  ];
  const pays = [...x.op.payments].sort((a, b) => b.paid_on.localeCompare(a.paid_on) || b.created_at.localeCompare(a.created_at));
  const data: Value[][] = pays.map((p) => [
    excelDate(p.paid_on), byId.get(p.contributor_id)?.name ?? '?', byId.get(p.contributor_id)?.group_name ?? '',
    p.amount, t(`method.${p.method}`), p.reference, x.opName(p.recorded_by), p.note,
  ]);
  banner(ws, cols.length, sheetTitle(x, 'xl.sheet_collections'), x.exported);
  table(ws, 4, 1, cols, data, { totalLabel: t('xl.total'), empty: t('pledges.no_payments'), filter: true });
  ws.pageSetup.printTitlesRow = '4:4';
}

function expensesSheet(wb: Workbook, x: Ctx) {
  const { t } = x;
  const ws = newSheet(wb, t('xl.sheet_expenses'), C.spent, 4);
  const cols: Col[] = [
    { header: t('common.date'), width: 14, kind: 'date' },
    { header: t('budget.category'), width: 20 },
    { header: t('budget.vendor'), width: 26 },
    { header: money(t('common.amount').replace(/\s*\([A-Z]{3}\)/, '')), width: 15, kind: 'money', total: 'sum' },
    { header: t('common.method'), width: 20 },
    { header: t('common.recorded_by'), width: 18 },
    { header: t('common.note'), width: 32, kind: 'wrap' },
  ];
  const list = [...x.op.expenses].sort((a, b) => b.spent_on.localeCompare(a.spent_on) || b.created_at.localeCompare(a.created_at));
  const data: Value[][] = list.map((e) => [
    excelDate(e.spent_on), x.catName(e.category_id), e.vendor, e.amount, t(`method.${e.method}`), x.opName(e.recorded_by), e.note,
  ]);
  banner(ws, cols.length, sheetTitle(x, 'xl.sheet_expenses'), x.exported);
  table(ws, 4, 1, cols, data, { totalLabel: t('xl.total'), empty: t('budget.no_expenses'), filter: true });
  ws.pageSetup.printTitlesRow = '4:4';
}

function budgetSheet(wb: Workbook, x: Ctx) {
  const { t, op } = x;
  const ws = newSheet(wb, t('xl.sheet_budget'), C.spent, 3);
  [30, 16, 16, 18, 16, 32].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  banner(ws, 6, sheetTitle(x, 'xl.sheet_budget'), x.exported);

  const count = new Map<string, number>();
  op.expenses.forEach((e) => count.set(e.category_id, (count.get(e.category_id) ?? 0) + 1));
  const cats = op.categories;
  const nums = cats.map((c) => [0, c.planned, c.spent]);
  const cols: Col[] = [
    { header: t('budget.category'), width: 30 },
    { header: money(t('budget.planned')), width: 16, kind: 'money', total: 'sum' },
    { header: money(t('budget.spent')), width: 16, kind: 'money', total: 'sum' },
    { header: money(t('budget.remaining')), width: 18, kind: 'money', total: 'sum' },
    { header: t('xl.used_pct'), width: 16, kind: 'pct', bar: C.barGold, total: withRatio(1, 2, nums) },
    { header: t('xl.expenses_n'), width: 32, kind: 'int', total: 'sum' },
  ];
  section(ws, 5, 1, 6, t('budget.categories'));
  const data: Value[][] = cats.map((c) => [c.name, c.planned, c.spent, c.planned - c.spent, ratio(c.spent, c.planned), count.get(c.id) ?? 0]);
  let r = table(ws, 6, 1, cols, data, { totalLabel: t('xl.total'), empty: t('xl.no_items'), widths: false });
  // Spending over the plan shows in the app's danger red.
  if (cats.length) {
    ws.addConditionalFormatting({
      ref: `E7:E${6 + cats.length}`,
      rules: [{ type: 'cellIs', operator: 'greaterThan', formulae: ['1'], priority: cfPriority++, style: { font: { color: { argb: C.danger }, bold: true } } }],
    });
  }

  r += 1;
  section(ws, r, 1, 6, t('xl.breakdown'));
  r += 2;
  for (const c of cats) {
    const items = op.expenses.filter((e) => e.category_id === c.id).sort((a, b) => a.spent_on.localeCompare(b.spent_on));
    ws.mergeCells(r, 1, r, 6);
    const head = ws.getCell(r, 1);
    head.value = `${c.name}   ·   ${t('budget.planned')}: ${c.planned.toLocaleString('en-US')}   ·   ${t('budget.spent')}: ${c.spent.toLocaleString('en-US')}`;
    head.font = { name: SERIF, size: 11.5, bold: true, color: { argb: C.goldText } };
    head.alignment = { vertical: 'middle', indent: 1 };
    for (let k = 1; k <= 6; k++) ws.getCell(r, k).fill = solid(C.cream);
    ws.getRow(r).height = 24;
    if (items.length === 0) {
      ws.mergeCells(r + 1, 1, r + 1, 6);
      const none = ws.getCell(r + 1, 1);
      none.value = t('budget.no_expenses');
      none.font = { name: SANS, size: 10, italic: true, color: { argb: C.muted } };
      none.alignment = { indent: 1, vertical: 'middle' };
      r += 3;
      continue;
    }
    r = table(ws, r + 1, 1, [
      { header: t('budget.vendor'), width: 0 },
      { header: t('common.date'), width: 0, kind: 'date' },
      { header: t('common.method'), width: 0 },
      { header: money(t('common.amount').replace(/\s*\([A-Z]{3}\)/, '')), width: 0, kind: 'money', total: 'sum' },
      { header: t('common.recorded_by'), width: 0 },
      { header: t('common.note'), width: 0, kind: 'wrap' },
    ], items.map((e) => [e.vendor || c.name, excelDate(e.spent_on), t(`method.${e.method}`), e.amount, x.opName(e.recorded_by), e.note]),
    { totalLabel: t('xl.subtotal'), widths: false });
    r += 1;
  }
}

function checklistSheet(wb: Workbook, x: Ctx) {
  const { t } = x;
  const ws = newSheet(wb, t('xl.sheet_checklist'), C.gold, 4);
  const tasks = x.op.tasks;
  const done = tasks.filter((k) => k.done).length;
  const cols: Col[] = [
    { header: t('tasks.phase'), width: 24 },
    { header: t('tasks.label'), width: 54, kind: 'wrap', total: () => `${done} / ${tasks.length}` },
    { header: t('xl.status'), width: 16, kind: 'pill', total: () => (tasks.length ? done / tasks.length : '') },
    { header: t('tasks.budget_line'), width: 22 },
    { header: t('tasks.note'), width: 34, kind: 'wrap' },
  ];
  // Keep the app's order: phases as they first appear, tasks in checklist order.
  const order: string[] = [];
  tasks.forEach((k) => { if (!order.includes(k.phase)) order.push(k.phase); });
  const sorted = order.flatMap((ph) => tasks.filter((k) => k.phase === ph));
  const data: Value[][] = sorted.map((k) => [
    k.phase || t('tasks.other'), k.label,
    k.done ? { text: t('xl.task_done'), tone: 'blue' } : { text: t('xl.task_open'), tone: 'grey' },
    (k.category_id && x.op.categories.find((c) => c.id === k.category_id)?.name) || '', k.note ?? '',
  ]);
  banner(ws, cols.length, sheetTitle(x, 'xl.sheet_checklist'), x.exported);
  const next = table(ws, 4, 1, cols, data, {
    totalLabel: t('xl.total'), empty: t('tasks.empty'), filter: true, muted: (i) => sorted[i].done,
  });
  if (tasks.length) ws.getCell(next - 1, 3).numFmt = FMT.pct;
  ws.pageSetup.printTitlesRow = '4:4';
}

function guestsSheet(wb: Workbook, x: Ctx) {
  const { t } = x;
  const ws = newSheet(wb, t('xl.sheet_guests'), C.received, 4);
  const tone = { confirmed: 'blue', pending: 'gold', declined: 'red' } as const;
  const guests = [...x.op.guests].sort((a, b) => a.name.localeCompare(b.name));
  const people = (list: typeof guests) => list.reduce((a, g) => a + (g.party_size ?? 1), 0);
  const cols: Col[] = [
    { header: t('common.name'), width: 32 },
    { header: t('common.phone'), width: 18 },
    { header: t('common.side'), width: 18, total: () => `${guests.length} ${t('guests.invited')}` },
    { header: t('guests.group'), width: 16 },
    { header: t('guests.people_col'), width: 10, kind: 'int', total: 'sum' },
    { header: t('guests.card'), width: 14, kind: 'pill', total: () => t('guests.n_sent', { n: guests.filter((g) => g.card_sent).length }) },
    { header: t('xl.rsvp'), width: 18, kind: 'pill',
      total: () => `${people(guests.filter((g) => g.status === 'confirmed'))} ${t('rsvp.confirmed')}` },
  ];
  const data: Value[][] = guests.map((g) => [
    g.name, g.phone ? displayPhone(g.phone) : '', t(`side.${g.side}`), g.group_name ?? '', g.party_size ?? 1,
    g.card_sent ? { text: t('guests.card_sent'), tone: 'blue' } : { text: t('guests.card_not_sent'), tone: 'grey' },
    { text: t(`rsvp.${g.status}`), tone: tone[g.status] },
  ]);
  banner(ws, cols.length, sheetTitle(x, 'xl.sheet_guests'), x.exported);
  table(ws, 4, 1, cols, data, { totalLabel: t('xl.total'), empty: t('guests.empty'), filter: true });
  ws.pageSetup.printTitlesRow = '4:4';
}

/** One page that sums up the rest: money tiles, then small tables. */
function dashboardSheet(wb: Workbook, x: Ctx) {
  const { t, op, lang } = x;
  const s = op.settings;
  const ws = newSheet(wb, t('xl.sheet_dashboard'), C.navy, 0);
  for (let c = 1; c <= 6; c++) ws.getColumn(c).width = 21;

  const days = daysUntil(s.wedding_date);
  const sub = [
    s.wedding_date ? `${t('xl.wedding')}: ${longDate(s.wedding_date, lang)}` : t('home.no_date'),
    s.venue,
    days !== null && days > 0 ? t('xl.days_left', { n: days }) : '',
  ].filter(Boolean).join('   ·   ');
  banner(ws, 6, s.couple_names, sub);
  ws.mergeCells(4, 1, 4, 6);
  const ex = ws.getCell(4, 1);
  ex.value = x.exported;
  ex.font = { name: SANS, size: 9.5, italic: true, color: { argb: C.muted } };
  ex.alignment = { horizontal: 'right' };

  const planned = sum(op.categories.map((c) => c.planned));
  const spent = sum(op.categories.map((c) => c.spent));
  const { pledged, received, outstanding } = op.totals;
  const pctTxt = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : '--');
  const owing = x.rows.filter((r) => r.balance > 0).length;
  const dl = daysUntil(s.deadline_date);
  const gap = planned - pledged;
  const tasksDone = op.tasks.filter((k) => k.done).length;

  const tiles = (r: number, items: { label: string; value: CellValue; fmt?: string; sub?: string; neg?: boolean }[]) => {
    items.forEach((it, i) => {
      const c = i + 1;
      const lab = ws.getCell(r, c);
      lab.value = it.label.toUpperCase();
      lab.fill = solid(C.navy);
      lab.font = { name: SANS, size: 8.5, bold: true, color: { argb: C.gold } };
      lab.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      const val = ws.getCell(r + 1, c);
      val.value = it.value;
      // Tiles colour a negative in the app's red themselves, so no [Red] here.
      if (it.fmt) val.numFmt = it.fmt === FMT.money ? '#,##0;-#,##0' : it.fmt;
      val.fill = solid(C.cream);
      val.font = { name: SERIF, size: 15, bold: true, color: { argb: it.neg ? C.danger : C.navy } };
      val.alignment = { horizontal: 'center', vertical: 'middle' };
      const sb = ws.getCell(r + 2, c);
      sb.value = it.sub ?? '';
      sb.fill = solid(C.cream);
      sb.font = { name: SANS, size: 9, color: { argb: C.muted } };
      sb.alignment = { horizontal: 'center', vertical: 'top', wrapText: true };
      const edge = { style: 'thin' as const, color: { argb: C.line } };
      for (const cell of [lab, val, sb]) cell.border = { left: edge, right: edge };
      sb.border = { left: edge, right: edge, bottom: { style: 'medium', color: { argb: C.gold } } };
    });
    ws.getRow(r).height = 30;
    ws.getRow(r + 1).height = 30;
    ws.getRow(r + 2).height = 20;
  };

  section(ws, 6, 1, 6, t('xl.money'));
  tiles(7, [
    { label: t('pool.planned'), value: planned, fmt: FMT.money },
    { label: t('pool.pledged'), value: pledged, fmt: FMT.money, sub: `${pctTxt(pledged, planned)} ${t('pool.of_budget')}` },
    { label: t('pool.received'), value: received, fmt: FMT.money, sub: `${pctTxt(received, pledged)} ${t('xl.of_pledged')}` },
    { label: t('pool.spent'), value: spent, fmt: FMT.money, sub: `${pctTxt(spent, planned)} ${t('pool.of_budget')}` },
    { label: t('pool.to_collect'), value: outstanding, fmt: FMT.money, sub: t('xl.owing', { n: owing }) },
    { label: t('pool.cash_on_hand').replace(/\s*\(.*\)/, ''), value: received - spent, fmt: FMT.money, neg: received - spent < 0 },
  ]);
  tiles(11, [
    { label: `${t('xl.wedding')} (${t('xl.days_unit')})`, value: days !== null && days >= 0 ? days : '--', sub: s.wedding_date ? longDate(s.wedding_date, lang) : '' },
    { label: `${t('settings.deadline_date')} (${t('xl.days_unit')})`, value: dl !== null && dl >= 0 ? dl : '--', sub: s.deadline_date ? longDate(s.deadline_date, lang) : '' },
    { label: t('home.tasks_done'), value: `${tasksDone} / ${op.tasks.length}`, sub: pctTxt(tasksDone, op.tasks.length) },
    { label: t('home.guests_confirmed'), value: `${op.guest_counts.people_confirmed ?? op.guest_counts.confirmed} / ${op.guest_counts.people ?? op.guest_counts.total}` },
    { label: t('xl.contributors_n'), value: op.totals.contributors },
    { label: (gap > 0 ? t('pool.shortfall') : t('pool.surplus')).replace(/\s*\(.*\)/, ''), value: Math.abs(gap), fmt: FMT.money, neg: gap > 0 },
  ]);

  // Pledges by status, grouped as the app's filter chips group them.
  let r = 15;
  section(ws, r, 1, 6, t('xl.by_status'));
  const groups: { status: PledgeStatus; rows: PledgeRow[] }[] = (['paid', 'partly', 'not_paid', 'overpaid', 'no_pledge'] as PledgeStatus[])
    .map((st) => ({ status: st, rows: x.rows.filter((row) => (st === 'not_paid' ? row.status === 'not_paid' || row.status === 'empty' : row.status === st)) }));
  const statusNums = groups.map((g) => [0, 0, sum(g.rows.map((row) => row.pledged)), sum(g.rows.map((row) => row.received))]);
  r = table(ws, r + 1, 1, [
    { header: t('xl.status'), width: 0, kind: 'pill' },
    { header: t('xl.contributors_n'), width: 0, kind: 'int', total: 'sum' },
    { header: money(t('pledges.pledged')), width: 0, kind: 'money', total: 'sum' },
    { header: money(t('pledges.received')), width: 0, kind: 'money', total: 'sum' },
    { header: money(t('pledges.balance')), width: 0, kind: 'money', total: 'sum' },
    { header: t('xl.paid_pct'), width: 0, kind: 'pct', bar: C.barBlue, total: withRatio(2, 3, statusNums) },
  ], groups.map((g) => {
    const pl = sum(g.rows.map((row) => row.pledged));
    const rc = sum(g.rows.map((row) => row.received));
    return [{ text: t(`pstatus.${g.status}`), tone: STATUS_TONE[g.status] }, g.rows.length, pl, rc,
      sum(g.rows.map((row) => row.balance)), ratio(rc, pl)];
  }), { totalLabel: t('xl.total'), widths: false });

  // Collections by method.
  r += 1;
  section(ws, r, 1, 6, t('xl.by_method'));
  const methods = [...new Set(op.payments.map((p) => p.method))];
  const methodRows = methods
    .map((m) => ({ m, list: op.payments.filter((p) => p.method === m) }))
    .sort((a, b) => sum(b.list.map((p) => p.amount)) - sum(a.list.map((p) => p.amount)));
  r = table(ws, r + 1, 1, [
    { header: t('common.method'), width: 0 },
    { header: t('xl.payments_n'), width: 0, kind: 'int', total: 'sum' },
    { header: money(t('common.amount').replace(/\s*\([A-Z]{3}\)/, '')), width: 0, kind: 'money', total: 'sum' },
    { header: t('xl.share_pct'), width: 0, kind: 'pct', bar: C.barGold, total: () => (received > 0 ? 1 : '') },
  ], methodRows.map(({ m, list }) => {
    const amt = sum(list.map((p) => p.amount));
    return [t(`method.${m}`), list.length, amt, ratio(amt, received)];
  }), { totalLabel: t('xl.total'), empty: t('pledges.no_payments'), widths: false });

  // Budget by category.
  r += 1;
  section(ws, r, 1, 6, t('xl.by_category'));
  const catNums = op.categories.map((c) => [0, c.planned, c.spent]);
  const catFirst = r + 2;
  r = table(ws, r + 1, 1, [
    { header: t('budget.category'), width: 0 },
    { header: money(t('budget.planned')), width: 0, kind: 'money', total: 'sum' },
    { header: money(t('budget.spent')), width: 0, kind: 'money', total: 'sum' },
    { header: money(t('budget.remaining')), width: 0, kind: 'money', total: 'sum' },
    { header: t('xl.used_pct'), width: 0, kind: 'pct', bar: C.barGold, total: withRatio(1, 2, catNums) },
  ], op.categories.map((c) => [c.name, c.planned, c.spent, c.planned - c.spent, ratio(c.spent, c.planned)]),
  { totalLabel: t('xl.total'), empty: t('xl.no_items'), widths: false });
  if (op.categories.length) {
    ws.addConditionalFormatting({
      ref: `E${catFirst}:E${catFirst + op.categories.length - 1}`,
      rules: [{ type: 'cellIs', operator: 'greaterThan', formulae: ['1'], priority: cfPriority++, style: { font: { color: { argb: C.danger }, bold: true } } }],
    });
  }

  // Checklist by phase.
  r += 1;
  section(ws, r, 1, 6, t('xl.by_phase'));
  const phases: string[] = [];
  op.tasks.forEach((k) => { if (!phases.includes(k.phase)) phases.push(k.phase); });
  const phaseNums = phases.map((ph) => {
    const list = op.tasks.filter((k) => k.phase === ph);
    return [0, list.filter((k) => k.done).length, list.length];
  });
  r = table(ws, r + 1, 1, [
    { header: t('tasks.phase'), width: 0 },
    { header: t('xl.done_n'), width: 0, kind: 'int', total: 'sum' },
    { header: t('xl.count'), width: 0, kind: 'int', total: 'sum' },
    { header: t('xl.done_pct'), width: 0, kind: 'pct', bar: C.barGold, total: withRatio(2, 1, phaseNums) },
  ], phases.map((ph, i) => [ph || t('tasks.other'), phaseNums[i][1], phaseNums[i][2], ratio(phaseNums[i][1], phaseNums[i][2])]),
  { totalLabel: t('xl.total'), empty: t('tasks.empty'), widths: false });

  // Guests.
  r += 1;
  section(ws, r, 1, 6, t('heading.guests'));
  // In people, with each invitation's party size added up.
  const gc = op.guest_counts;
  const g = {
    total: gc.people ?? gc.total, confirmed: gc.people_confirmed ?? gc.confirmed,
    pending: gc.people_pending ?? gc.pending, declined: gc.people_declined ?? gc.declined,
  };
  table(ws, r + 1, 1, [
    { header: t('xl.rsvp'), width: 0, kind: 'pill' },
    { header: t('xl.count'), width: 0, kind: 'int', total: 'sum' },
    { header: t('xl.share_pct'), width: 0, kind: 'pct', bar: C.barBlue, total: () => (g.total ? 1 : '') },
  ], ([['confirmed', 'blue'], ['pending', 'gold'], ['declined', 'red']] as const).map(([k, tone]) =>
    [{ text: t(`rsvp.${k}`), tone }, g[k], ratio(g[k], g.total)]),
  { totalLabel: t('xl.total'), widths: false });

  ws.pageSetup.orientation = 'portrait';
}

// ---------------------------------------------------------------- entry points

export function buildWorkbook(ExcelJS: ExcelModule, op: OperatorState, lang: Lang, kind: ExportKind): Workbook {
  cfPriority = 1;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Wedding Planner';
  wb.created = new Date();
  const ops = new Map(op.operators.map((o) => [o.id, o.name]));
  const cats = new Map(op.categories.map((c) => [c.id, c.name]));
  const t = (key: TKey, vars?: Record<string, string | number>) => translate(lang, key, vars);
  const x: Ctx = {
    lang, t, op,
    rows: buildPledgeRows(op.contributors, op.payments),
    opName: (id) => (id ? ops.get(id) ?? '?' : ''),
    catName: (id) => cats.get(id) ?? '?',
    exported: t('xl.exported', { date: eventDateTime(new Date().toISOString(), lang), name: op.me.name }),
  };
  if (kind === 'full') {
    dashboardSheet(wb, x);
    budgetSheet(wb, x);
    pledgesSheet(wb, x);
    collectionsSheet(wb, x);
    expensesSheet(wb, x);
    checklistSheet(wb, x);
    guestsSheet(wb, x);
  } else {
    pledgesSheet(wb, x);
    collectionsSheet(wb, x);
  }
  return wb;
}

export function fileName(op: OperatorState, lang: Lang, kind: ExportKind): string {
  const base = op.settings.couple_names.normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-') || 'Wedding';
  const what = translate(lang, kind === 'full' ? 'xl.file_report' : 'xl.sheet_pledges');
  return `${base}-${what}-${todayISO()}.xlsx`;
}

/** Build the workbook and hand it to the browser as a download. */
export async function downloadWorkbook(op: OperatorState, lang: Lang, kind: ExportKind): Promise<void> {
  const mod = await import('exceljs');
  const ExcelJS = ((mod as { default?: ExcelModule }).default ?? mod) as ExcelModule;
  const wb = buildWorkbook(ExcelJS, op, lang, kind);
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName(op, lang, kind);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
