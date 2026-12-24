import type { BudgetWorkspace } from "./household-financial-budget";

export const copyMoneyPattern = /^[0-9]{1,15}(\.[0-9]{1,3})?$/;
export const copyUuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ordinaryTypes = ["income", "expense", "saving", "contribution"] as const;
type OrdinaryType = (typeof ordinaryTypes)[number];
export type CopySchedule = { expected_date: string; expected_amount: string };
type SourceSchedule = CopySchedule & { id: string };
type SourceItem = {
  item_name: string; item_type: OrdinaryType; category_id: string | null;
  account_id: string | null; planned_amount: string; schedule: SourceSchedule[];
};
export type CopyBudgetRow = {
  id: string; source: SourceItem; include: boolean;
  planned_amount: string; schedule: CopySchedule[];
};
export type BudgetCopyPreview = {
  sourceMonth: string; sourceBudgetId: string; rows: CopyBudgetRow[];
};

const record = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const uuid = (v: unknown): v is string => typeof v === "string" && copyUuidPattern.test(v);
const optionalId = (v: unknown): v is string | null => v === null || uuid(v);
const isOrdinary = (v: unknown): v is OrdinaryType =>
  typeof v === "string" && ordinaryTypes.some(t => t === v);
const validMonth = (v: unknown): v is string =>
  typeof v === "string" && /^(?:20[0-9]{2}|2100)-(0[1-9]|1[0-2])$/.test(v);

export function previousBudgetMonth(month: string): string | null {
  if (!validMonth(month)) return null;
  const [year, number] = month.split("-").map(Number);
  const previous = number === 1 ? String(year - 1) + "-12" :
    String(year) + "-" + String(number - 1).padStart(2, "0");
  return validMonth(previous) ? previous : null;
}
function lastDay(month: string): number {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number, 0)).getUTCDate();
}
export function validCopyDate(v: unknown, month: string): v is string {
  if (!validMonth(month) || typeof v !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(v) || v.slice(0, 7) !== month) return false;
  const day = Number(v.slice(8));
  return day >= 1 && day <= lastDay(month);
}
export function copyFils(v: unknown): bigint | null {
  if (typeof v !== "string" || !copyMoneyPattern.test(v)) return null;
  const [integer, fraction = ""] = v.split(".");
  return BigInt(integer) * BigInt(1000) + BigInt(fraction.padEnd(3, "0"));
}
export function copyMoneyText(fils: bigint): string {
  return (fils / BigInt(1000)).toString() + "." +
    (fils % BigInt(1000)).toString().padStart(3, "0");
}
function originalMoney(v: unknown): string {
  if (typeof v === "number" && (!Number.isSafeInteger(Math.round(v * 1000)) ||
      v !== Number(v.toFixed(3)))) throw new Error("Unrepresentable budget amount");
  const f = copyFils(typeof v === "number" ? v.toFixed(3) : v);
  if (f === null) throw new Error("Invalid source amount");
  return copyMoneyText(f);
}
function shiftDate(date: string, target: string): string {
  return target + "-" + String(Math.min(Number(date.slice(8)), lastDay(target))).padStart(2, "0");
}

export function buildBudgetCopyPreview(source: BudgetWorkspace, target: string): BudgetCopyPreview | null {
  const previous = previousBudgetMonth(target);
  if (!previous || source.budgetMonth !== previous + "-01" || !source.snapshot) return null;
  const { budget, items, schedule } = source.snapshot;
  if (!uuid(budget.id)) throw new Error("Invalid source budget");
  const ordinary = items.filter(i => isOrdinary(i.item_type));
  if (!ordinary.length) return null;
  const seen = new Set<string>();
  const rows: CopyBudgetRow[] = ordinary.map(i => {
    if (!uuid(i.id) || seen.has(i.id) || !isOrdinary(i.item_type) ||
        typeof i.item_name !== "string" || !i.item_name.trim() || i.item_name.length > 200 ||
        !optionalId(i.category_id) || !optionalId(i.account_id)) throw new Error("Invalid source item");
    seen.add(i.id);
    const planned = originalMoney(i.planned_amount);
    const sourceSchedule: SourceSchedule[] = schedule.filter(s => s.budget_item_id === i.id).map(s => {
      if (!uuid(s.id) || !validCopyDate(s.expected_date, previous) ||
          s.installment_id != null) throw new Error("Invalid source schedule");
      return { id: s.id, expected_date: s.expected_date, expected_amount: originalMoney(s.expected_amount) };
    }).sort((a,b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    const projected = sourceSchedule.map(s => ({
      expected_date: shiftDate(s.expected_date, target), expected_amount: s.expected_amount
    }));
    return { id: i.id, include: true, planned_amount: planned, schedule: projected,
      source: { item_name: i.item_name, item_type: i.item_type, category_id: i.category_id,
        account_id: i.account_id, planned_amount: planned, schedule: sourceSchedule } };
  });
  if (rows.length > 200) throw new Error("Too many budget items to copy");
  return { sourceMonth: previous, sourceBudgetId: budget.id, rows };
}

function parseSchedule(value: unknown, month: string, original: boolean): CopySchedule[] | SourceSchedule[] | null {
  if (!Array.isArray(value) || value.length > 366) return null;
  const result: (CopySchedule | SourceSchedule)[] = [];
  const seen = new Set<string>();
  for (const r of value) {
    if (!record(r) || !validCopyDate(r.expected_date, month)) return null;
    const f = copyFils(r.expected_amount);
    if (f === null || f <= BigInt(0)) return null;
    const row = { expected_date: r.expected_date, expected_amount: copyMoneyText(f) };
    if (original) {
      if (!uuid(r.id) || seen.has(r.id)) return null;
      seen.add(r.id);
      result.push({ id: r.id, ...row });
    } else result.push(row);
  }
  return original ? (result as SourceSchedule[]).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0) : result as CopySchedule[];
}
export function parseReviewedBudgetRows(value: unknown, target: string): CopyBudgetRow[] | null {
  const previous = previousBudgetMonth(target);
  if (!previous || !Array.isArray(value) || !value.length || value.length > 200) return null;
  const seen = new Set<string>();
  const result: CopyBudgetRow[] = [];
  for (const r of value) {
    if (!record(r) || !uuid(r.id) || seen.has(r.id) || typeof r.include !== "boolean" ||
        !record(r.source)) return null;
    seen.add(r.id);
    const s = r.source;
    if (typeof s.item_name !== "string" || !s.item_name.trim() || s.item_name.length > 200 ||
        !isOrdinary(s.item_type) || !optionalId(s.category_id) || !optionalId(s.account_id)) return null;
    const original = copyFils(s.planned_amount);
    const priorSchedule = parseSchedule(s.schedule, previous, true) as SourceSchedule[] | null;
    if (original === null || !priorSchedule) return null;
    const planned = r.include ? copyFils(r.planned_amount) : original;
    const schedule = r.include ? parseSchedule(r.schedule, target, false) as CopySchedule[] | null : [];
    if (planned === null || !schedule ||
        schedule.reduce((n, q) => n + (copyFils(q.expected_amount) ?? BigInt(0)), BigInt(0)) > planned) return null;
    result.push({ id: r.id, include: r.include, planned_amount: copyMoneyText(planned), schedule,
      source: { item_name: s.item_name, item_type: s.item_type, category_id: s.category_id,
        account_id: s.account_id, planned_amount: copyMoneyText(original), schedule: priorSchedule } });
  }
  return result.some(r => r.include) ? result : null;
}
