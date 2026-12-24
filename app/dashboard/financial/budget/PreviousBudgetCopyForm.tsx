"use client";

import { useActionState, useState } from "react";
import HouseholdActionDialog from "../HouseholdActionDialog";
import { copyPreviousBudget } from "./actions";
import { copyFils, copyMoneyText, parseReviewedBudgetRows, type BudgetCopyPreview,
  type CopyBudgetRow, type CopySchedule } from "../../../../lib/household-budget-copy";

const initial = { success: false, message: "" };
const field = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";
const button = "rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50";
const labels = { income:"إيراد", expense:"مصروف", saving:"ادخار", contribution:"مساهمة واردة" };

export default function PreviousBudgetCopyForm({ preview, target }: {
  preview: BudgetCopyPreview; target: string;
}) {
  const [rows, setRows] = useState<CopyBudgetRow[]>(() => preview.rows.map(r => ({
    ...r, schedule: r.schedule.map(s=>({...s}))
  })));
  const [opening, setOpening] = useState("");
  const [name, setName] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [state, action, pending] = useActionState(copyPreviousBudget, initial);
  const checked = parseReviewedBudgetRows(rows,target);
  const valid = checked !== null;
  const picked = rows.filter(r=>r.include);
  const total = (inflow:boolean) => picked.filter(r=>
    (r.source.item_type==="income"||r.source.item_type==="contribution")===inflow
  ).reduce((n,r)=>n+(copyFils(r.planned_amount)??BigInt(0)),BigInt(0));
  function update(id:string, patch:Partial<Pick<CopyBudgetRow,"include"|"planned_amount"|"schedule">>) {
    setRows(old=>old.map(r=>r.id===id?{...r,...patch}:r));
    setConfirmed(false);
  }
  function updateSchedule(row:CopyBudgetRow,index:number,patch:Partial<CopySchedule>) {
    update(row.id,{schedule:row.schedule.map((s,i)=>i===index?{...s,...patch}:s)});
  }

  return <HouseholdActionDialog title={"نسخ ميزانية "+preview.sourceMonth+" إلى "+target} triggerLabel="نسخ ميزانية الشهر السابق" size="wide" busy={pending} closeOnSettled={false}>
    <form action={action} className="space-y-4">
      <input type="hidden" name="budget_month" value={target}/>
      <input type="hidden" name="source_budget_id" value={preview.sourceBudgetId}/>
      <input type="hidden" name="reviewed_rows" value={JSON.stringify(checked??[])}/>
      <input type="hidden" name="confirmed" value={confirmed?"true":"false"}/>
      <p className="rounded-lg bg-blue-50 p-3 text-sm text-blue-900">راجع البنود والمبالغ والجدولة. يُقترح يوم الاستحقاق المناظر في الشهر الجديد. أقساط القروض تُحتسب من القوالب النشطة وجدول الأقساط للشهر الجديد، ولا تُنسخ المدفوعات الفعلية أو المطابقات أو ملاحظات الشهر السابق.</p>
      <fieldset disabled={pending} className="space-y-4">
        <div className="grid gap-3 md:grid-cols-2">
          <label className="block text-sm">اسم الميزانية (اختياري)<input name="budget_name" type="text" maxLength={200}
            className={field} value={name} onChange={e=>{setName(e.target.value);setConfirmed(false)}} placeholder={"ميزانية شهر "+target}/></label>
          <label className="block text-sm">السيولة الافتتاحية التخطيطية (د.ب)<input name="opening_liquidity" dir="ltr" inputMode="decimal" required
            pattern="-?[0-9]{1,15}(\.[0-9]{1,3})?" className={field} value={opening}
            onChange={e=>{setOpening(e.target.value);setConfirmed(false)}}/></label>
        </div>
        <div className="space-y-3">
          {rows.map(r=><section key={r.id} className={"rounded-lg border p-3 "+(r.include?"border-slate-200":"border-slate-100 bg-slate-50")}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 font-semibold">
                <input type="checkbox" checked={r.include} onChange={e=>update(r.id,{include:e.target.checked})}/>
                {r.source.item_name}<span className="text-xs font-normal text-slate-500">{labels[r.source.item_type]}</span>
              </label>
              <label className="text-xs text-slate-600">المبلغ المخطط (د.ب)
                <input dir="ltr" inputMode="decimal" className={field+" max-w-40"} value={r.planned_amount}
                  disabled={!r.include} maxLength={19}
                  onChange={e=>update(r.id,{planned_amount:e.target.value})} aria-label={"المبلغ المخطط "+r.source.item_name}/>
              </label>
            </div>
            {r.include&&<div className="mt-3 space-y-2">
              {r.schedule.map((s,i)=><div key={i} className="grid items-end gap-2 sm:grid-cols-[1fr_1fr_auto]">
                <label className="text-xs">تاريخ الدفعة<input aria-label={"تاريخ دفعة "+r.source.item_name} type="date" dir="ltr"
                  min={target+"-01"} max={target+"-"+String(new Date(Date.UTC(Number(target.slice(0,4)),Number(target.slice(5)),0)).getUTCDate()).padStart(2,"0")}
                  className={field} value={s.expected_date} onChange={e=>updateSchedule(r,i,{expected_date:e.target.value})}/></label>
                <label className="text-xs">المبلغ المجدول (د.ب)<input dir="ltr" inputMode="decimal" className={field}
                  maxLength={19} value={s.expected_amount} onChange={e=>updateSchedule(r,i,{expected_amount:e.target.value})}/></label>
                <button type="button" className="rounded border border-slate-300 px-3 py-2 text-sm" onClick={()=>update(r.id,{schedule:r.schedule.filter((_,j)=>j!==i)})}>إزالة الموعد</button>
              </div>)}
              {r.schedule.length===0&&<p className="text-xs text-slate-500">غير مجدول — يمكن جدولة البند في المسودة.</p>}
              <button type="button" className="rounded border border-blue-300 px-3 py-1.5 text-sm text-blue-800" disabled={r.schedule.length>=366}
                onClick={()=>update(r.id,{schedule:[...r.schedule,{expected_date:target+"-01",expected_amount:r.planned_amount}]})}>إضافة موعد</button>
            </div>}
          </section>)}
        </div>
        {valid&&<div className="grid gap-2 rounded-lg bg-slate-100 p-3 text-sm sm:grid-cols-2">
          <p>الوارد المخطط المقترح: <strong dir="ltr">{copyMoneyText(total(true))} د.ب</strong></p>
          <p>الصادر المخطط المقترح (قبل أقساط القروض): <strong dir="ltr">{copyMoneyText(total(false))} د.ب</strong></p>
        </div>}
        {!valid&&<p role="status" className="text-sm text-amber-800">اختر بندًا واحدًا على الأقل، وتأكد من صحة المبالغ والتواريخ وألا يتجاوز مجموع الدفعات المبلغ المخطط لكل بند.</p>}
        <label className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm">
          <input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>
          راجعت البنود وأوافق على إنشاء مسودة قابلة للتعديل. لا يمثل ذلك اعتماد الميزانية أو تنفيذ أي حركة مالية.
        </label>
      </fieldset>
      {state.message&&<p role={state.success?"status":"alert"} className={"rounded p-3 text-sm "+(state.success?"bg-green-50 text-green-800":"bg-red-50 text-red-800")}>{state.message}</p>}
      <button type="submit" className={button} disabled={pending||!valid||!confirmed||!opening.trim()} data-management-button-tone="success">{pending?"جارٍ النسخ...":"إنشاء مسودة من الشهر السابق"}</button>
    </form>
  </HouseholdActionDialog>;
}
