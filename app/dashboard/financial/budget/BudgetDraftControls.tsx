"use client";

import HouseholdActionDialog from "../HouseholdActionDialog";



import { useActionState, useEffect, useState, type ReactNode } from "react";
import type { BudgetRow } from "../../../../lib/household-financial-budget";
import { saveDraftItem, saveDraftSchedule, changeDraftStatus } from "./draft-actions";

const initial = { success: false, message: "" };
const field = "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";
const button = "rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60";
const smallPanel = "space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4";
const kindLabels: Record<string, string> = { income: "إيراد", expense: "مصروف", saving: "ادخار", contribution: "مساهمة واردة", liability_payment: "سداد التزام" };
const str = (v: unknown) => typeof v === "string" || typeof v === "number" ? String(v) : "";
const money = (v: unknown) => Number(v ?? 0).toLocaleString("en-GB", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block text-sm font-medium text-slate-700">{label}{children}</label>;
}
function Message({ state }: { state: typeof initial }) {
  return state.message ? <p className={"rounded-lg p-3 text-sm " + (state.success ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800")} role={state.success ? "status" : "alert"}>{state.message}</p> : null;
}
function Confirm({ text }: { text: string }) {
  return <label className="flex items-center gap-2 text-sm font-medium text-slate-700"><input type="checkbox" name="confirmed" value="true" required />{text}</label>;
}
function ItemForm({ budgetId, item, categories, accounts }: { budgetId: string; item?: BudgetRow; categories: BudgetRow[]; accounts: BudgetRow[] }) {
  const [state, action, pending] = useActionState(saveDraftItem, initial);
  const [kind, setKind] = useState(str(item?.item_type) || "expense");
  const [name, setName] = useState(str(item?.item_name));
  const [amount, setAmount] = useState(str(item?.planned_amount));
  const [category, setCategory] = useState(str(item?.category_id));
  const [account, setAccount] = useState(str(item?.account_id));
  const [notes, setNotes] = useState(str(item?.notes));
  const [reason, setReason] = useState("");
  useEffect(() => {
    if (state.success && !item) { setName(""); setAmount(""); setNotes(""); setReason(""); }
  }, [state, item]);
  const categoryType = kind === "contribution" ? "income" : kind;
  const eligibleCategories = categories.filter(c => c.id === category || (c.active !== false && (c.category_type === categoryType || (kind === "saving" && c.category_type === "expense"))));
  const eligibleAccounts = accounts.filter(a => a.id === account || (a.active !== false && !accounts.some(c => c.parent_id === a.id)));
  return <HouseholdActionDialog title={item ? "تعديل البند: " + str(item.item_name) : "إضافة بند لهذا الشهر فقط"} triggerLabel={item ? "تعديل البند" : "إضافة بند"} size="wide" busy={pending} closeOnSettled={false}>
           <form action={action} className={smallPanel}>
    <input type="hidden" name="operation" value={item ? "update" : "create"} />
    <input type="hidden" name="budget_id" value={budgetId} />
    <input type="hidden" name="item_id" value={str(item?.id)} />
    <fieldset className="grid gap-3 md:grid-cols-2 lg:grid-cols-3" disabled={pending}>
      <Field label="اسم البند"><input className={field} name="item_name" value={name} onChange={e => setName(e.target.value)} required maxLength={200} /></Field>
      <Field label="نوع البند"><select className={field} name="item_type" value={kind} onChange={e => {setKind(e.target.value); setCategory(""); setAccount("");}}>{Object.entries(kindLabels).filter(([k]) => k !== "liability_payment").map(([k,v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
      <Field label="المبلغ المخطط (د.ب)"><input className={field} name="planned_amount" dir="ltr" value={amount} onChange={e => setAmount(e.target.value)} inputMode="decimal" required pattern="[0-9]{1,15}(\.[0-9]{1,3})?" /></Field>
      <Field label="التصنيف"><select className={field} name="category_id" value={category} onChange={e => setCategory(e.target.value)}><option value="">بدون تصنيف</option>{eligibleCategories.map(c => <option key={str(c.id)} value={str(c.id)}>{str(c.category_code)} — {str(c.category_name || c.name)}</option>)}</select></Field>
      <Field label="الحساب المرتبط"><select className={field} name="account_id" value={account} onChange={e => setAccount(e.target.value)}><option value="">بدون حساب مرتبط</option>{eligibleAccounts.map(a => <option key={str(a.id)} value={str(a.id)}>{str(a.account_code)} — {str(a.account_name || a.name)}</option>)}</select></Field>
      <Field label="ملاحظات"><input className={field} name="notes" value={notes} onChange={e => setNotes(e.target.value)} maxLength={2000} /></Field>
      <Field label={item ? "سبب التعديل" : "سبب الإضافة (اختياري)"}><input className={field} name="reason" value={reason} onChange={e => setReason(e.target.value)} required={!!item} minLength={item ? 3 : undefined} maxLength={500} /></Field>
    </fieldset>
    {item && <p className="text-xs text-slate-500">إذا كان المبلغ الجديد أقل من مجموع التدفقات المجدولة، عدّل الجدول أولاً.</p>}
    <Message state={state} />
    <button className={button} type="submit" disabled={pending} data-management-button-tone="success">{pending ? "جارٍ الحفظ..." : "حفظ بند الميزانية"}</button>
  </form>
         </HouseholdActionDialog>;
}
type Flow = { date: string; amount: string; key: number };
function ScheduleForm({ budgetId, item, month, existing }: { budgetId: string; item: BudgetRow; month: string; existing: BudgetRow[] }) {
  const [state, action, pending] = useActionState(saveDraftSchedule, initial);
  const [rows, setRows] = useState<Flow[]>(() => existing.map((r,i) => ({ date: str(r.expected_date), amount: str(r.expected_amount), key: i })));
  const [nextKey, setNextKey] = useState(existing.length);
  const [reason, setReason] = useState("");
  const [year, mon] = month.split("-").map(Number);
  const last = new Date(Date.UTC(year, mon, 0)).getUTCDate();
  const total = rows.reduce((s,r) => s + (Number(r.amount) || 0), 0);
  return <HouseholdActionDialog title={"جدولة التدفقات: " + str(item.item_name)} triggerLabel={"جدولة التدفقات (" + existing.length + ")"} size="wide" busy={pending} closeOnSettled={false}>
           <form action={action} className={smallPanel}>
    <input type="hidden" name="budget_id" value={budgetId} />
    <input type="hidden" name="item_id" value={str(item.id)} />
    <input type="hidden" name="budget_month" value={month} />
    <p className="text-sm text-slate-700">المخطط: <b dir="ltr">{money(item.planned_amount)}</b> د.ب — مجموع الدفعات المدخلة: <b dir="ltr">{money(total)}</b> د.ب</p>
    <fieldset disabled={pending} className="space-y-3">
      {rows.map((r,i) => <div key={r.key} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <Field label="تاريخ الدفعة"><input className={field} type="date" name="expected_date" min={month + "-01"} max={month + "-" + String(last).padStart(2,"0")} required value={r.date} onChange={e => setRows(old => old.map((x,j) => j === i ? {...x,date:e.target.value} : x))} /></Field>
        <Field label="المبلغ (د.ب)"><input className={field} name="expected_amount" dir="ltr" inputMode="decimal" required pattern="[0-9]{1,15}(\.[0-9]{1,3})?" value={r.amount} onChange={e => setRows(old => old.map((x,j) => j === i ? {...x,amount:e.target.value} : x))} /></Field>
        <button type="button" className="rounded-lg border border-red-300 px-3 py-2 text-sm text-red-700" onClick={() => setRows(old => old.filter((_,j) => j !== i))} data-management-button-tone="danger">إزالة الدفعة</button>
      </div>)}
      {rows.length === 0 && <p className="text-sm text-slate-500">لا توجد دفعات في الجدول الجديد.</p>}
      <button type="button" disabled={rows.length >= 366} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800" onClick={() => {setRows(old => [...old, {date:"",amount:"",key:nextKey}]); setNextKey(k => k+1);}} data-management-button-tone="payment">إضافة دفعة</button>
      <Field label="سبب تعديل الجدول"><input className={field} name="reason" required minLength={3} maxLength={500} value={reason} onChange={e => setReason(e.target.value)} /></Field>
      <Confirm text="أؤكد استبدال جدول هذا البند بالدفعات المدخلة." />
    </fieldset>
    <Message state={state} />
    <button type="submit" className={button} disabled={pending} data-management-button-tone="success">{pending ? "جارٍ الحفظ..." : "حفظ جدول التدفقات"}</button>
  </form>
         </HouseholdActionDialog>;
}
function DeleteForm({ budgetId, itemId, itemName }: { budgetId: string; itemId: string; itemName: string }) {
  const [state, action, pending] = useActionState(saveDraftItem, initial);
  return <HouseholdActionDialog title={"حذف البند: " + itemName} triggerLabel="حذف من المسودة" danger busy={pending} closeOnSettled={false}>
           <form action={action} className="space-y-3 rounded-lg border border-red-200 bg-red-50 p-4">
    <input type="hidden" name="operation" value="delete" /><input type="hidden" name="budget_id" value={budgetId} /><input type="hidden" name="item_id" value={itemId} />
    <fieldset disabled={pending} className="space-y-3">
      <Field label="سبب الحذف"><input className={field} name="reason" required minLength={3} maxLength={500} /></Field>
      <Confirm text="أؤكد حذف البند وجدولته من هذه المسودة فقط؛ لا يحذف القالب الدوري." />
    </fieldset>
    <Message state={state} />
    <button type="submit" className="rounded-lg bg-red-700 px-4 py-2 text-sm text-white disabled:opacity-60" disabled={pending} data-management-button-tone="danger">حذف البند</button>
  </form>
         </HouseholdActionDialog>;
}
function StatusForm({ budgetId, status, unscheduled }: { budgetId: string; status: string; unscheduled: number }) {
  const [state, action, pending] = useActionState(changeDraftStatus, initial);
  const approve = status === "draft";
  return <HouseholdActionDialog title={approve ? "اعتماد الميزانية" : "إعادة فتح الميزانية"} busy={pending} closeOnSettled={false}>
           <form action={action} className={smallPanel}>
    <input type="hidden" name="budget_id" value={budgetId} /><input type="hidden" name="operation" value={approve ? "approve" : "reopen"} />
    <p className="text-sm font-semibold">{approve ? "اعتماد الميزانية" : "إعادة فتح الميزانية"}</p>
    {approve && unscheduled > 0 && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">توجد تدفقات غير مجدولة قيمتها {money(unscheduled)} د.ب. راجع تأثيرها على السيولة اليومية قبل الاعتماد.</p>}
    <p className="text-sm text-slate-600">{approve ? "الاعتماد يقفل تعديل بنود المسودة وتدفقاتها ولا ينشئ قيوداً محاسبية." : "إعادة الفتح تحول الميزانية إلى مسودة إذا لم تكن لديها تخصيصات فعلية."}</p>
    <fieldset disabled={pending} className="space-y-3">
      <Field label="سبب العملية"><input className={field} name="reason" required minLength={3} maxLength={500} /></Field>
      <Confirm text={approve ? "راجعت الميزانية وأؤكد اعتمادها." : "أؤكد إعادة فتح الميزانية."} />
    </fieldset>
    <Message state={state} />
    <button type="submit" className={button} disabled={pending}>{pending ? "جارٍ التنفيذ..." : approve ? "اعتماد الميزانية" : "إعادة فتح الميزانية"}</button>
  </form>
         </HouseholdActionDialog>;
}

export function BudgetDraftControls({ budget, month, items, schedule, categories, accounts, unscheduled }: {
  budget: BudgetRow; month: string; items: BudgetRow[]; schedule: BudgetRow[]; categories: BudgetRow[]; accounts: BudgetRow[]; unscheduled: number;
}) {
  const budgetId = str(budget.id);
  const status = str(budget.status);
  if (!budgetId || !["draft","approved"].includes(status)) return null;
  return <div className="space-y-4">
    {status === "draft" && <>
      <div className="mt-3"><ItemForm budgetId={budgetId} categories={categories} accounts={accounts} /></div>
      <div className="space-y-2">{items.map(item => {
        const id = str(item.id);
        const flows = schedule.filter(r => r.budget_item_id === id);
        const linked = item.item_type === "liability_payment";
        return <div key={id} className="rounded-lg border border-slate-200 p-3">
          <p className="text-sm font-semibold text-slate-800">{str(item.item_name)} — <span dir="ltr">{money(item.planned_amount)}</span> د.ب — {kindLabels[str(item.item_type)] || str(item.item_type)}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {linked ? <p className="text-sm text-slate-600">هذا البند مرتبط بجدول أقساط الالتزام، ولا يُعدل أو يُحذف من هنا.</p> : <>
              <div className="mt-2"><ItemForm key={JSON.stringify(item)} budgetId={budgetId} item={item} categories={categories} accounts={accounts} /></div>
              <div className="mt-2"><ScheduleForm key={JSON.stringify(flows) + str(item.planned_amount)} budgetId={budgetId} item={item} month={month} existing={flows} /></div>
              <div className="mt-2"><DeleteForm budgetId={budgetId} itemId={id} itemName={str(item.item_name)} /></div>
            </>}
          </div>
        </div>;
      })}</div>
    </>}
    <StatusForm key={budgetId + ":" + status} budgetId={budgetId} status={status} unscheduled={unscheduled} />
  </div>;
}
