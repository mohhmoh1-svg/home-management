"use client";

import HouseholdActionDialog from "../HouseholdActionDialog";



import { useActionState, useState } from "react";
import type { BudgetRow } from "../../../../lib/household-financial-budget";
import { changeActualAllocation } from "./matching-actions";

const initial = { success: false, message: "" };
const field = "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";
const button = "rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60";
const str = (v: unknown) => typeof v === "string" || typeof v === "number" ? String(v) : "";
const money = (v: unknown) => Number(v ?? 0).toLocaleString("en-GB", {minimumFractionDigits:3, maximumFractionDigits:3});
const hasId = (v: unknown) => typeof v === "string" && v !== "";
function compatible(item: BudgetRow, source: BudgetRow): boolean {
  if (!hasId(item.id)) return false;
  if (item.item_type === "liability_payment") {
    if (source.source_type !== "liability_payment" || !hasId(item.liability_id) || item.liability_id !== source.liability_id) return false;
  } else if (["income","expense","contribution"].includes(str(item.item_type))) {
    const expected = item.item_type === "contribution" ? "income" : item.item_type;
    if (expected !== source.source_type || (hasId(item.category_id) && item.category_id !== source.category_id)) return false;
  } else return false;
  return !hasId(item.account_id) || item.account_id === source.account_id;
}
function Message({ state }: { state: typeof initial }) {
  return state.message ? <p className={"rounded-lg p-2 text-sm " + (state.success ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800")} role={state.success ? "status" : "alert"}>{state.message}</p> : null;
}

export function AllocateActualForm({ budgetId, source, items }: { budgetId: string; source: BudgetRow; items: BudgetRow[] }) {
  const [state, action, pending] = useActionState(changeActualAllocation, initial);
  const candidates = items.filter(i => compatible(i, source));
  const [itemId, setItemId] = useState(candidates.length === 1 ? str(candidates[0].id) : "");
  const [amount, setAmount] = useState(str(source.unallocated_amount));
  const [reason, setReason] = useState("");
  if (!candidates.length) return <p className="text-sm text-amber-800">لا يوجد بند متوافق مع الحركة.</p>;
  const validSelection = candidates.some(i => i.id === itemId);
  return <HouseholdActionDialog title="مطابقة الحركة مع الميزانية" triggerLabel="مطابقة" description={str(source.transaction_date) + " — " + money(source.unallocated_amount) + " د.ب متاح للمطابقة"} busy={pending} closeOnSettled={false}>
           <form action={action} className="mt-2 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
      <input type="hidden" name="operation" value="allocate" />
      <input type="hidden" name="budget_id" value={budgetId} />
      <input type="hidden" name="transaction_entry_id" value={str(source.transaction_entry_id)} />
      <fieldset className="space-y-2" disabled={pending}>
        <label className="block text-sm">بند الميزانية
          <select name="item_id" value={itemId} onChange={e => setItemId(e.target.value)} required className={field}>
            <option value="">اختر البند</option>
            {candidates.map(i => <option key={str(i.id)} value={str(i.id)}>{str(i.item_name)} — {money(i.planned_amount)} د.ب</option>)}
          </select>
        </label>
        <label className="block text-sm">المبلغ المراد مطابقته (د.ب)
          <input name="allocated_amount" value={amount} onChange={e => setAmount(e.target.value)} dir="ltr" inputMode="decimal" required pattern="[0-9]{1,15}(\.[0-9]{1,3})?" className={field} />
        </label>
        <p className="text-xs text-slate-600">المتاح للمطابقة: <span dir="ltr">{money(source.unallocated_amount)}</span> د.ب</p>
        <label className="block text-sm">سبب المطابقة<input name="reason" value={reason} onChange={e => setReason(e.target.value)} required minLength={3} maxLength={500} className={field} /></label>
        <label className="flex items-center gap-2 text-sm"><input name="confirmed" type="checkbox" value="true" required />أؤكد ربط المبلغ بالبند المحدد.</label>
      </fieldset>
      <Message state={state} />
      <button type="submit" className={button} disabled={pending || !validSelection || Number(amount) <= 0 || Number(amount) > Number(source.unallocated_amount)} data-management-button-tone="success">{pending ? "جارٍ الحفظ..." : "حفظ المطابقة"}</button>
    </form>
         </HouseholdActionDialog>;
}

export function RemoveActualForm({ budgetId, allocation }: { budgetId: string; allocation: BudgetRow }) {
  const [state, action, pending] = useActionState(changeActualAllocation, initial);
  const [reason, setReason] = useState("");
  return <HouseholdActionDialog title="إلغاء المطابقة" danger description={str(allocation.transaction_date) + " — " + money(allocation.allocated_amount) + " د.ب"} busy={pending} closeOnSettled={false}>
           <form action={action} className="mt-2 space-y-2 rounded-lg border border-red-200 bg-red-50 p-3">
      <input type="hidden" name="operation" value="remove" />
      <input type="hidden" name="budget_id" value={budgetId} />
      <input type="hidden" name="item_id" value={str(allocation.budget_item_id)} />
      <input type="hidden" name="allocation_id" value={str(allocation.allocation_id)} />
      <fieldset disabled={pending} className="space-y-2">
        <label className="block text-sm">سبب إلغاء المطابقة<input name="reason" value={reason} onChange={e => setReason(e.target.value)} required minLength={3} maxLength={500} className={field} /></label>
        <label className="flex items-center gap-2 text-sm"><input name="confirmed" type="checkbox" value="true" required />أؤكد إلغاء الربط فقط؛ القيد الأصلي لا يتغير.</label>
      </fieldset>
      <Message state={state} />
      <button type="submit" className="rounded-lg bg-red-700 px-3 py-2 text-sm text-white disabled:opacity-60" disabled={pending} data-management-button-tone="neutral">إلغاء المطابقة</button>
    </form>
         </HouseholdActionDialog>;
}
