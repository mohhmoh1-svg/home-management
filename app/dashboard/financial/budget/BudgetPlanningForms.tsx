"use client";

import HouseholdActionDialog from "../HouseholdActionDialog";



import { useActionState, useEffect, useState, type ReactNode } from "react";
import type { BudgetRow } from "../../../../lib/household-financial-budget";
import { saveTemplate, generateBudget } from "./actions";

const initial = { success: false, message: "" };
const field = "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";
const button = "rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60";
const kindLabels = { income: "إيراد", expense: "مصروف", contribution: "مساهمة واردة", saving: "ادخار", liability_payment: "سداد التزام" };
const scheduleLabels = { fixed_day: "يوم محدد", date_range: "فترة خلال الشهر", flexible: "مرن", liability_schedule: "جدول أقساط الالتزام" };
const str = (v: unknown) => typeof v === "string" || typeof v === "number" ? String(v) : "";
const month = (v: unknown) => str(v).slice(0, 7);
function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block text-sm font-medium text-slate-700">{label}{children}</label>;
}
function Result({ state }: { state: typeof initial }) {
  if (!state.message) return null;
  return <p role={state.success ? "status" : "alert"} className={"rounded-lg p-3 text-sm " + (state.success ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800")}>{state.message}</p>;
}

export function TemplateForm({ selectedMonth, template, categories, accounts, liabilities }: {
  selectedMonth: string; template?: BudgetRow;
  categories: BudgetRow[]; accounts: BudgetRow[]; liabilities: BudgetRow[];
}) {
  const [state, action, pending] = useActionState(saveTemplate, initial);
  const [kind, setKind] = useState(str(template?.item_type) || "expense");
  const [mode, setMode] = useState(str(template?.schedule_type) || "flexible");
  const [category, setCategory] = useState(str(template?.category_id));
  const [account, setAccount] = useState(str(template?.account_id));
  const [liability, setLiability] = useState(str(template?.liability_id));
  const [name, setName] = useState(str(template?.item_name));
  const [amount, setAmount] = useState(str(template?.monthly_amount));
  const [start, setStart] = useState(month(template?.start_month) || selectedMonth);
  const [end, setEnd] = useState(month(template?.end_month));
  const [from, setFrom] = useState(str(template?.start_day));
  const [to, setTo] = useState(str(template?.end_day));
  const [active, setActive] = useState(template?.active === false ? "false" : "true");
  const [reason, setReason] = useState("");
  useEffect(() => {
    if (state.success && !template) { setName(""); setAmount(""); setReason(""); }
  }, [state, template]);
  const isLiability = kind === "liability_payment";
  const categoryType = kind === "contribution" ? "income" : kind;
  const allowedCategories = categories.filter(c =>
    c.id === category || (c.active !== false && (c.category_type === categoryType || (kind === "saving" && c.category_type === "expense")))
  );
  const allowedAccounts = accounts.filter(a => a.id === account || (a.active !== false && !accounts.some(child => child.parent_id === a.id)));
  const allowedLiabilities = liabilities.filter(l => l.id === liability || l.status === "active");
  const changeKind = (next: string) => {
    setKind(next); setCategory(""); setAccount(""); setLiability("");
    setMode(next === "liability_payment" ? "liability_schedule" : "flexible");
    setFrom(""); setTo("");
  };
  return <HouseholdActionDialog title={template ? "تعديل قالب: " + str(template.item_name) : "إضافة قالب دوري"} triggerLabel={template ? "تعديل" : "إضافة قالب دوري"} size="wide" busy={pending} closeOnSettled={false}>
           <form action={action} className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
    <input type="hidden" name="id" value={str(template?.id)} />
    <fieldset disabled={pending} className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
      <Field label="اسم البند"><input name="item_name" required maxLength={200} className={field} value={name} onChange={e => setName(e.target.value)} /></Field>
      <Field label="نوع البند"><select name="item_type" className={field} value={kind} onChange={e => changeKind(e.target.value)}>{Object.entries(kindLabels).map(([k,v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
      <Field label={isLiability ? "المبلغ الشهري المرجعي (د.ب)" : "المبلغ الشهري (د.ب)"}><input name="monthly_amount" dir="ltr" inputMode="decimal" required pattern="[0-9]{1,15}(\.[0-9]{1,3})?" className={field} value={amount} onChange={e => setAmount(e.target.value)} /></Field>
      <Field label="التصنيف"><select name="category_id" className={field} value={category} onChange={e => setCategory(e.target.value)}><option value="">بدون تصنيف</option>{allowedCategories.map(c => <option key={str(c.id)} value={str(c.id)}>{str(c.category_code)} — {str(c.category_name || c.name)}</option>)}</select></Field>
      <Field label="الحساب المرتبط (إن لزم)"><select name="account_id" className={field} value={account} onChange={e => setAccount(e.target.value)}><option value="">بدون حساب مرتبط</option>{allowedAccounts.map(a => <option key={str(a.id)} value={str(a.id)}>{str(a.account_code)} — {str(a.account_name || a.name)}</option>)}</select></Field>
      {isLiability && <Field label="الالتزام"><select name="liability_id" required className={field} value={liability} onChange={e => setLiability(e.target.value)}><option value="">اختر الالتزام</option>{allowedLiabilities.map(l => <option key={str(l.id)} value={str(l.id)}>{str(l.liability_name || l.name)}</option>)}</select></Field>}
      <Field label="من شهر"><input name="start_month" type="month" min="2000-01" max="2100-12" required className={field} value={start} onChange={e => setStart(e.target.value)} /></Field>
      <Field label="إلى شهر (اختياري)"><input name="end_month" type="month" min={start || "2000-01"} max="2100-12" className={field} value={end} onChange={e => setEnd(e.target.value)} /></Field>
      <Field label="جدولة التدفق"><select name="schedule_type" className={field} value={mode} onChange={e => setMode(e.target.value)}>{Object.entries(scheduleLabels).filter(([k]) => isLiability ? k === "liability_schedule" : k !== "liability_schedule").map(([k,v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
      {(mode === "fixed_day" || mode === "date_range") && <Field label={mode === "fixed_day" ? "يوم الاستحقاق" : "من يوم"}><input type="number" name="start_day" min={1} max={31} required className={field} value={from} onChange={e => setFrom(e.target.value)} /></Field>}
      {mode === "date_range" && <Field label="إلى يوم"><input type="number" name="end_day" min={from || 1} max={31} required className={field} value={to} onChange={e => setTo(e.target.value)} /></Field>}
      <Field label="الحالة"><select name="active" className={field} value={active} onChange={e => setActive(e.target.value)}><option value="true">نشط</option><option value="false">غير نشط</option></select></Field>
      <Field label={template ? "سبب التعديل" : "ملاحظة (اختيارية)"}><input name="reason" required={!!template} minLength={template ? 3 : undefined} maxLength={500} className={field} value={reason} onChange={e => setReason(e.target.value)} /></Field>
    </fieldset>
    {isLiability && <p className="text-sm text-slate-600">المبلغ الفعلي المخطط في كل شهر يأتي من جدول أقساط الالتزام، وليس من المبلغ المرجعي.</p>}
    {mode === "date_range" && <p className="text-sm text-slate-600">الفترة تحفظ في القالب؛ توزيع المبلغ على تواريخ محددة يتم عند جدولة الميزانية.</p>}
    <Result state={state} />
    <button type="submit" disabled={pending} className={button} data-management-button-tone="success">{pending ? "جارٍ الحفظ..." : template ? "حفظ التعديل" : "حفظ القالب"}</button>
  </form>
         </HouseholdActionDialog>;
}

export function GenerateBudgetForm({ selectedMonth }: { selectedMonth: string }) {
  const [state, action, pending] = useActionState(generateBudget, initial);
  const [opening, setOpening] = useState("");
  const [name, setName] = useState("");
  return <HouseholdActionDialog title={"إنشاء مسودة الميزانية — " + selectedMonth} triggerLabel="إنشاء مسودة الميزانية" size="wide" busy={pending} closeOnSettled={false}>
           <form action={action} className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
    <input name="budget_month" value={selectedMonth} type="hidden" />
    <fieldset disabled={pending} className="grid gap-3 md:grid-cols-2">
      <Field label="اسم الميزانية (اختياري)"><input name="budget_name" maxLength={200} className={field} value={name} onChange={e => setName(e.target.value)} placeholder={"ميزانية شهر " + selectedMonth} /></Field>
      <Field label="السيولة الافتتاحية التخطيطية (د.ب)"><input name="opening_liquidity" dir="ltr" inputMode="decimal" required pattern="-?[0-9]{1,15}(\.[0-9]{1,3})?" className={field} value={opening} onChange={e => setOpening(e.target.value)} /></Field>
    </fieldset>
    <p className="text-sm text-slate-600">أدخل الرصيد المخطط في بداية الشهر، وليس السيولة الفعلية الحالية بالضرورة. تُنقل القوالب النشطة السارية لهذا الشهر إلى مسودة مستقلة.</p>
    <Result state={state} />
    <button type="submit" disabled={pending} className={button} data-management-button-tone="success">{pending ? "جارٍ الإنشاء..." : "إنشاء مسودة الميزانية"}</button>
  </form>
         </HouseholdActionDialog>;
}
