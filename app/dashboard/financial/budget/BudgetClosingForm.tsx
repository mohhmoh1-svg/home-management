"use client";

import HouseholdActionDialog from "../HouseholdActionDialog";



import { useActionState } from "react";
import type { BudgetClosureReadiness } from "../../../../lib/household-financial-budget";
import { closeBudget } from "./closing-actions";

const initial = { success: false, message: "" };

export function BudgetClosingForm({ budgetId, readiness, writeEnabled }: {
  budgetId: string;
  readiness: BudgetClosureReadiness;
  writeEnabled: boolean;
}) {
  const [state, action, pending] = useActionState(closeBudget, initial);
  const checks = [
    { ok: readiness.monthEnded, label: "انتهاء شهر الميزانية", detail: "ابتداءً من " + readiness.eligibleFrom },
    { ok: readiness.periodsClosed, label: "إغلاق الفترات المحاسبية التي تغطي الشهر", detail: readiness.periodsClosed ? "مكتمل" : "لم تكتمل التغطية بفترات مغلقة" },
    { ok: readiness.actualsMatched, label: "مطابقة جميع الحركات الفعلية المؤهلة", detail: "الحركات غير المطابقة بالكامل: " + String(readiness.unmatchedCount) }
  ];
  const allowed = readiness.ready && writeEnabled && !state.success;
  return <div className="space-y-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
    <ul className="space-y-2 text-sm">
      {checks.map(c => <li key={c.label} className="flex flex-wrap items-start justify-between gap-2">
        <span className={c.ok ? "font-medium text-green-800" : "font-medium text-amber-800"}>{c.ok ? "✓ " : "○ "}{c.label}</span>
        <span className="text-slate-600">{c.detail}</span>
      </li>)}
    </ul>
      {!readiness.ready && <p className="text-sm text-amber-800">الإغلاق غير متاح حتى تكتمل الشروط أعلاه.</p>}
      {!writeEnabled && <p className="text-sm text-slate-600">وضع القراءة فقط.</p>}
    <HouseholdActionDialog title="إغلاق الميزانية نهائياً" triggerLabel="إغلاق الميزانية" danger disabled={!allowed} busy={pending} closeOnSettled={false}>
      <form action={action} className="space-y-3">
      <input type="hidden" name="budget_id" value={budgetId} />
      <fieldset disabled={!allowed || pending} className="space-y-3 disabled:opacity-60">
        <label className="block text-sm font-medium text-slate-700">سبب الإغلاق
          <input name="reason" required minLength={3} maxLength={500}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
        </label>
        <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
          <input type="checkbox" name="confirmed" value="true" required />
          أؤكد الإغلاق النهائي للميزانية وحفظ تقريرها دون إنشاء حركة محاسبية.
        </label>
        <button type="submit" disabled={!allowed || pending}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60" data-management-button-tone="neutral">
          {pending ? "جارٍ الإغلاق..." : "إغلاق الميزانية"}
        </button>
      </fieldset>
      {state.message && <p role={state.success ? "status" : "alert"}
        className={"rounded-lg p-3 text-sm " + (state.success ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800")}>{state.message}</p>}
    </form>
    </HouseholdActionDialog>
  </div>;
}
