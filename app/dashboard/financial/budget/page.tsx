import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { TemplateForm, GenerateBudgetForm } from "./BudgetPlanningForms";
import PreviousBudgetCopyForm from "./PreviousBudgetCopyForm";
import { buildBudgetCopyPreview, previousBudgetMonth, type BudgetCopyPreview } from "../../../../lib/household-budget-copy";
import { BudgetDraftControls } from "./BudgetDraftControls";
import { BudgetClosingForm } from "./BudgetClosingForm";
import { AllocateActualForm, RemoveActualForm } from "./BudgetMatchingForms";

import { requireHouseholdFinancialAccess } from "../../../../lib/household-financial-access";
import {
  currentHouseholdBudgetMonth,
  validHouseholdBudgetMonth,
  getHouseholdBudgetWorkspace,
  type BudgetRow,
  type BudgetWorkspace
} from "../../../../lib/household-financial-budget";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const path = "/dashboard/financial/budget";
const card = "rounded-xl border border-slate-200 bg-white p-5 shadow-sm";
const button = "rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800";
const typeLabels: Record<string, string> = {
  income: "إيراد",
  expense: "مصروف",
  saving: "ادخار",
  contribution: "مساهمة واردة",
  liability_payment: "سداد التزام"
};
const statusLabels: Record<string, string> = {
  draft: "مسودة",
  approved: "معتمدة",
  closed: "مغلقة"
};
const scheduleLabels: Record<string, string> = {
  fixed_day: "يوم محدد",
  date_range: "فترة خلال الشهر",
  flexible: "مرن",
  liability_schedule: "جدول الالتزام"
};

function label(value: unknown): string {
  return typeof value === "string" && value.trim() !== "" ? value : "—";
}

function amount(value: unknown): string {
  if ((typeof value !== "string" && typeof value !== "number") ||
      String(value).trim() === "" || !Number.isFinite(Number(value))) return "—";
  return Number(value).toLocaleString("en-GB", {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3
  });
}

function date(value: unknown): string {
  if (typeof value !== "string") return "—";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? match[3] + "-" + match[2] + "-" + match[1] : "—";
}

function type(value: unknown): string {
  return typeLabels[label(value)] ?? label(value);
}

function status(value: unknown): string {
  return statusLabels[label(value)] ?? label(value);
}

function Money({ value }: { value: unknown }) {
  return <span dir="ltr" className="whitespace-nowrap tabular-nums">{amount(value)}</span>;
}

function metricTone(value: unknown): string {
  return typeof value === "number" || (typeof value === "string" && value !== "")
    ? Number(value) < 0 ? "text-red-700" : "text-slate-900"
    : "text-slate-500";
}

function Metric({ title, value, detail, financial = true }: {
  title: string; value: unknown; detail?: string; financial?: boolean;
}) {
  return <article className={card}>
    <p className="text-sm text-slate-600">{title}</p>
    <p className={"mt-3 text-2xl font-bold " + (financial ? metricTone(value) : "text-slate-900")}>
      {financial ? <Money value={value} /> : String(value ?? "—")}
      {financial && <span className="mr-2 text-sm font-normal text-slate-500">د.ب</span>}
    </p>
    {detail && <p className="mt-2 text-xs text-slate-500">{detail}</p>}
  </article>;
}

function Section({ title, description, children }: {
  title: string; description?: string; children: ReactNode;
}) {
  return <section className={card + " space-y-4"}>
    <div>
      <h2 className="text-lg font-bold text-slate-900">{title}</h2>
      {description && <p className="mt-1 text-sm text-slate-600">{description}</p>}
    </div>
    {children}
  </section>;
}

type Column = { title: string; cell: (row: BudgetRow) => ReactNode; numeric?: boolean };
function DataTable({ rows, columns, empty }: {
  rows: BudgetRow[]; columns: Column[]; empty: string;
}) {
  if (!rows.length) return <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">{empty}</p>;
  return <div className="overflow-x-auto">
    <table className="w-full border-collapse text-right text-sm">
      <thead className="bg-slate-50 text-slate-600">
        <tr>{columns.map((c, i) => <th key={i} scope="col" className="whitespace-nowrap px-3 py-3 font-semibold">{c.title}</th>)}</tr>
      </thead>
      <tbody>{rows.map((r, index) => <tr key={String(r.id ?? r.transaction_entry_id ?? r.item_id ?? r.plan_date ?? index) + ":" + index} className="border-b border-slate-100 last:border-b-0">
        {columns.map((c, i) => <td key={i} className={"px-3 py-3 align-top " + (c.numeric ? "whitespace-nowrap tabular-nums" : "")}>{c.cell(r)}</td>)}
      </tr>)}</tbody>
    </table>
  </div>;
}

function named(rows: BudgetRow[], id: unknown, fields: string[]): string {
  if (typeof id !== "string") return "—";
  const row = rows.find(r => r.id === id);
  if (!row) return "—";
  for (const field of fields) if (typeof row[field] === "string" && row[field]) return String(row[field]);
  return "—";
}

function templateSchedule(row: BudgetRow): string {
  const mode = label(row.schedule_type);
  if (mode === "fixed_day" && row.start_day != null) return "يوم " + String(row.start_day);
  if (mode === "date_range" && row.start_day != null && row.end_day != null) return "من يوم " + String(row.start_day) + " إلى " + String(row.end_day);
  return scheduleLabels[mode] ?? mode;
}

function BudgetDetails({ data, writeEnabled, copyPreview, copyPreviewFailed }: {
  data: BudgetWorkspace; writeEnabled: boolean; copyPreview: BudgetCopyPreview | null; copyPreviewFailed: boolean;
}) {
  const monthly = data.monthlySummary;
  const snapshot = data.snapshot;
  const annual = data.annualSummary;
  const items = snapshot?.items ?? [];
  const budget = snapshot?.budget;
  const canMatch = writeEnabled && data.actualMatchingEnabled && budget?.status === "approved";
  const planningMonth = data.budgetMonth.slice(0, 7);
  const eligibleTemplates = data.templates.some(t => t.active === true && typeof t.start_month === "string" && t.start_month <= data.budgetMonth && (t.end_month == null || (typeof t.end_month === "string" && t.end_month >= data.budgetMonth)));
  const itemName = (id: unknown) => named(items, id, ["item_name"]);
  const category = (id: unknown) => named(data.categories, id, ["category_name", "name"]);
  const account = (id: unknown) => named(data.accounts, id, ["account_name", "name"]);
  const liability = (id: unknown) => named(data.liabilities, id, ["liability_name", "name"]);

  return <div className="space-y-6">
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Metric title="السيولة الفعلية المسجلة" value={data.liquidity} detail={"حتى " + date(data.asOf)} />
      <Metric title="الإيرادات والمساهمات المخططة" value={monthly?.planned_inflows} />
      <Metric title="المصروفات والالتزامات المخططة" value={monthly?.planned_outflows} />
      <Metric title="السيولة الختامية المخططة" value={monthly?.planned_closing_liquidity} detail={snapshot ? "تشمل السيولة الافتتاحية التخطيطية" : undefined} />
    </div>

    <Section title="الميزانية الشهرية">
      {budget && monthly ? <>
        <div className="flex flex-wrap items-center gap-3">
          <h3 className="font-semibold">{label(budget.budget_name)}</h3>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-sm">{status(budget.status)}</span>
        </div>
        {data.closingReportFrozen && <div className="space-y-2 rounded-lg bg-green-50 p-4 text-sm text-green-800">
          <p className="font-semibold">تم إغلاق الميزانية. الأرقام الفعلية والمطابقات المعروضة محفوظة عند الإغلاق.</p>
          {data.closingReportChangedInLedger && <p className="rounded-lg bg-amber-50 p-3 text-amber-900">طرأ تغيير محاسبي لاحق على بيانات الأداء الفعلي. لم يتغير تقرير الإغلاق التاريخي؛ راجع الحركات المحاسبية الحالية.</p>}
        </div>}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Metric title="السيولة الافتتاحية التخطيطية" value={monthly.opening_liquidity} />
          <Metric title="الفائض أو العجز المخطط" value={monthly.planned_surplus} />
          <Metric title="الإيرادات الفعلية المطابقة" value={monthly.allocated_inflows} />
          <Metric title="المصروفات الفعلية المطابقة" value={monthly.allocated_outflows} />
        </div>
        <div className="grid gap-2 rounded-lg bg-amber-50 p-4 text-sm sm:grid-cols-2">
          <p>إيرادات لم تُجدول: <strong><Money value={monthly.unscheduled_inflows} /> د.ب</strong></p>
          <p>مصروفات لم تُجدول: <strong><Money value={monthly.unscheduled_outflows} /> د.ب</strong></p>
        </div>
      </> : <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">لم تُنشأ ميزانية لهذا الشهر بعد.</p>}
      {writeEnabled && !budget && copyPreview && <PreviousBudgetCopyForm key={planningMonth} target={planningMonth} preview={copyPreview}/>}
      {writeEnabled && !budget && copyPreviewFailed && <p role="status" className="text-sm text-amber-800">تعذر تحميل ميزانية الشهر السابق للنسخ. حدّث الصفحة.</p>}
      {writeEnabled && !budget && (eligibleTemplates ? <GenerateBudgetForm key={planningMonth} selectedMonth={planningMonth} /> : !copyPreview && <p className="text-sm text-slate-600">أضف قالباً نشطاً سارياً لهذا الشهر أولاً.</p>)}
      <div className="flex flex-wrap gap-2">
        {data.budgets.map(b => typeof b.budget_month === "string" && validHouseholdBudgetMonth(b.budget_month.slice(0, 7))
          ? <Link key={String(b.id)} href={path + "?month=" + b.budget_month.slice(0, 7)}
              className={"rounded-lg border px-3 py-2 text-sm " + (b.budget_month === data.budgetMonth ? "border-blue-600 bg-blue-50 text-blue-800" : "border-slate-200 text-slate-700")}>
              {b.budget_month.slice(0, 7)} — {status(b.status)}
            </Link>
          : null)}
      </div>
    </Section>

    <Section title="قوالب الميزانية" description="البنود الدورية الشهرية المحفوظة؛ القوالب لا تُنشئ حركة محاسبية.">
      {writeEnabled && <div className="mt-3"><TemplateForm key={planningMonth} selectedMonth={planningMonth} categories={data.categories} accounts={data.accounts} liabilities={data.liabilities} /></div>}
      <DataTable rows={data.templates} empty="لا توجد قوالب ميزانية محفوظة." columns={[
        {title: "البند", cell: r => label(r.item_name)},
        {title: "النوع", cell: r => type(r.item_type)},
        {title: "المبلغ الشهري (د.ب)", cell: r => <Money value={r.monthly_amount} />, numeric: true},
        {title: "التوقيت", cell: templateSchedule},
        {title: "من شهر", cell: r => label(r.start_month).slice(0, 7)},
        {title: "إلى شهر", cell: r => r.end_month ? label(r.end_month).slice(0, 7) : "مستمر"},
        {title: "الحالة", cell: r => r.active === true ? "نشط" : r.active === false ? "غير نشط" : "—"},
        ...(writeEnabled ? [{title: "الإجراء", cell: (r: BudgetRow) => <div className="mt-2"><TemplateForm key={String(r.id) + ":" + String(r.updated_at ?? "")} selectedMonth={planningMonth} template={r} categories={data.categories} accounts={data.accounts} liabilities={data.liabilities} /></div>}] : [])
      ]} />
    </Section>

    {writeEnabled && budget && snapshot && (budget.status === "draft" || budget.status === "approved") && <Section title="إدارة الميزانية الشهرية" description="تعديل المسودة وجدولة التدفقات واعتمادها. لا تنشئ هذه العمليات حركات محاسبية.">
      <BudgetDraftControls key={String(budget.id)} budget={budget} month={planningMonth} items={items} schedule={snapshot.schedule} categories={data.categories} accounts={data.accounts} unscheduled={Number(monthly?.unscheduled_inflows ?? 0) + Number(monthly?.unscheduled_outflows ?? 0)} />
    </Section>}

    {budget?.status === "approved" && <Section title="إغلاق الميزانية" description="إغلاق نهائي بعد انتهاء الشهر وإغلاق الفترات المحاسبية واكتمال المطابقة.">
      {data.closureReadiness ? <BudgetClosingForm key={String(budget.id)} budgetId={String(budget.id)} readiness={data.closureReadiness} writeEnabled={writeEnabled && data.closingEnabled} />
        : <p className="text-sm text-amber-800">لا تتوفر بيانات جاهزية الإغلاق.</p>}
    </Section>}

    <Section title={data.closingReportFrozen ? "الأداء الشهري عند الإغلاق" : "الأداء الشهري"} description={data.closingReportFrozen ? "تقرير تاريخي محفوظ عند إغلاق الميزانية." : "المبالغ الفعلية هنا هي الحركات المالية المرحلة والمطابقة مع بنود الميزانية، وليست كل الحركات المرحلة."}>
      <DataTable rows={data.performance} empty="لا توجد بنود ميزانية لهذا الشهر." columns={[
        {title: "البند", cell: r => label(r.item_name)},
        {title: "النوع", cell: r => type(r.item_type)},
        {title: "المخطط (د.ب)", cell: r => <Money value={r.planned_amount} />, numeric: true},
        {title: "الفعلي المطابق (د.ب)", cell: r => <Money value={r.actual_amount} />, numeric: true},
        {title: "المتبقي (د.ب)", cell: r => <Money value={r.remaining_amount} />, numeric: true},
        {title: "الفرق: فعلي − مخطط", cell: r => <Money value={r.variance_amount} />, numeric: true},
        {title: "نسبة التنفيذ", cell: r => r.achievement_percent == null ? "—" : String(r.achievement_percent) + "%"}
      ]} />
    </Section>

    <Section title="جدول التدفقات المخططة">
      <DataTable rows={snapshot?.schedule ?? []} empty="لا توجد دفعات مجدولة." columns={[
        {title: "التاريخ", cell: r => date(r.expected_date)},
        {title: "البند", cell: r => itemName(r.budget_item_id)},
        {title: "المبلغ (د.ب)", cell: r => <Money value={r.expected_amount} />, numeric: true},
        {title: "المصدر", cell: r => r.installment_id ? "قسط التزام" : "جدولة الميزانية"}
      ]} />
    </Section>

    <Section title="السيولة اليومية المتوقعة" description="توقع تخطيطي يعتمد على السيولة الافتتاحية والتدفقات المجدولة فقط، ولا يمثل الرصيد البنكي الفعلي.">
      <DataTable rows={data.dailyPlan} empty="لا توجد خطة يومية حتى تُنشأ الميزانية." columns={[
        {title: "اليوم", cell: r => date(r.plan_date)},
        {title: "الوارد (د.ب)", cell: r => <Money value={r.expected_inflow} />, numeric: true},
        {title: "الصادر (د.ب)", cell: r => <Money value={r.expected_outflow} />, numeric: true},
        {title: "الرصيد المخطط (د.ب)", cell: r => <span className={r.shortfall === true ? "font-semibold text-red-700" : ""}><Money value={r.scheduled_balance} /></span>, numeric: true},
        {title: "العجز", cell: r => r.shortfall === true ? "عجز متوقع" : r.shortfall === false ? "لا يوجد" : "—"}
      ]} />
    </Section>

    <Section title={data.closingReportFrozen ? "الحركات غير المطابقة عند الإغلاق" : "الحركات الفعلية غير المطابقة"} description="الحركات المرحلة المؤهلة للمطابقة مع الميزانية. التحويلات الداخلية والأرصدة الافتتاحية ليست إيرادات أو مصروفات للميزانية.">
      <DataTable rows={data.unallocatedActuals} empty="لا توجد مبالغ فعلية غير مطابقة لهذا الشهر." columns={[
        {title: "التاريخ", cell: r => date(r.transaction_date)},
        {title: "نوع الحركة", cell: r => type(r.source_type)},
        {title: "التصنيف أو الالتزام", cell: r => r.liability_id ? liability(r.liability_id) : category(r.category_id)},
        {title: "الحساب", cell: r => account(r.account_id)},
        {title: "الفعلي (د.ب)", cell: r => <Money value={r.actual_amount} />, numeric: true},
        {title: "المطابق (د.ب)", cell: r => <Money value={r.allocated_amount} />, numeric: true},
        {title: "غير المطابق (د.ب)", cell: r => <strong className="text-amber-800"><Money value={r.unallocated_amount} /></strong>, numeric: true},
        ...(canMatch ? [{title: "الإجراء", cell: (r: BudgetRow) => <AllocateActualForm key={String(r.transaction_entry_id) + ":" + String(r.unallocated_amount)} budgetId={String(budget?.id)} source={r} items={items} />}] : [])
      ]} />
    </Section>

    <Section title={data.closingReportFrozen ? "المطابقات المحاسبية عند الإغلاق" : "المطابقات المحاسبية"} description={data.closingReportFrozen ? "المطابقات التاريخية كما كانت عند الإغلاق، وليست قراءة مباشرة للحركات الحالية." : "تربط المبالغ المرحلة بالميزانية دون تعديل القيد المحاسبي. تستبعد الحركات المعكوسة من الأداء الفعلي."}>
      {!canMatch && data.actualMatchingEnabled && <p className="text-sm text-slate-500">تتاح إدارة المطابقات للميزانية المعتمدة فقط.</p>}
      <DataTable rows={data.actualAllocations} empty="لا توجد مطابقات لهذا الشهر." columns={[
        {title: "البند", cell: r => itemName(r.budget_item_id)},
        {title: "تاريخ الحركة", cell: r => date(r.transaction_date)},
        {title: "التصنيف", cell: r => category(r.category_id)},
        {title: "الحساب", cell: r => account(r.account_id)},
        {title: "المبلغ المطابق (د.ب)", cell: r => <Money value={r.allocated_amount} />, numeric: true},
        {title: "المبلغ الفعلي الساري (د.ب)", cell: r => <Money value={r.effective_amount} />, numeric: true},
        {title: "الحالة", cell: r => r.allocation_status === "effective" ? "سارية" : r.allocation_status === "excluded" ? "مستبعدة (الحركة غير سارية)" : "—"},
        ...(canMatch ? [{title: "الإجراء", cell: (r: BudgetRow) => <RemoveActualForm key={String(r.allocation_id)} budgetId={String(budget?.id)} allocation={r} />}] : [])
      ]} />
    </Section>

    <Section title={"ملخص سنة " + String(annual.year)} description="يشمل الميزانيات المعتمدة والمغلقة فقط؛ المسودات غير مدرجة.">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Metric title="الأشهر المدرجة" value={annual.included_months} financial={false} />
        <Metric title="الإيرادات المخططة" value={annual.planned_inflows} />
        <Metric title="المصروفات المخططة" value={annual.planned_outflows} />
        <Metric title="الفائض أو العجز السنوي المخطط" value={annual.planned_surplus} />
      </div>
      <p className="text-sm text-slate-600">الأشهر غير المدرجة: {String(annual.missing_months ?? "—")}</p>
    </Section>
  </div>;
}

export default async function BudgetPage({ searchParams }: {
  searchParams: Promise<{ month?: string | string[] }>;
}) {
  try {
    await requireHouseholdFinancialAccess();
  } catch {
    redirect("/dashboard");
  }

  const writeEnabled = process.env.HOUSEHOLD_FINANCIAL_OPERATIONS_ENABLED === "true" && process.env.HOUSEHOLD_BUDGET_WRITE_ENABLED === "true";
  const params = await searchParams;
  const month = validHouseholdBudgetMonth(params.month) ? params.month : currentHouseholdBudgetMonth();
  let data: BudgetWorkspace | null = null;
  try {
    data = await getHouseholdBudgetWorkspace(month);
  } catch (error) {
    // Keep details of the signed database request out of the response.
    console.error("Budget workspace unavailable", error instanceof Error ? error.name : "unknown");
  }

  let copyPreview: BudgetCopyPreview | null = null;
  let copyPreviewFailed = false;
  const previous = previousBudgetMonth(month);
  if(writeEnabled && data && !data.snapshot && previous) {
    try {
      copyPreview = buildBudgetCopyPreview(await getHouseholdBudgetWorkspace(previous), month);
    } catch {
      copyPreviewFailed = true;
      console.error("Previous budget preview unavailable");
    }
  }

  return <main dir="rtl" className="min-h-screen space-y-6 bg-slate-100 p-4 text-slate-900 sm:p-6">
    <Link href="/dashboard/financial" className="text-sm font-medium text-blue-700 hover:underline">العودة إلى الإدارة المالية</Link>
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl font-bold">الميزانية والتخطيط المالي</h1>
        <p className="mt-2 text-sm text-slate-600">{writeEnabled ? (data?.closingEnabled ? "إدارة الميزانية والمطابقة والإغلاق المشروط." : data?.actualMatchingEnabled ? "إدارة الميزانية والمطابقة — الإغلاق غير مفعّل." : "إدارة القوالب والمسودات والاعتماد — المطابقة والإغلاق غير مفعّلين.") : "وضع القراءة — إنشاء الميزانيات وتعديلها والمطابقة غير مفعّلة."}</p>
      </div>
      <form method="get" action={path} className="flex flex-wrap items-end gap-2">
        <label className="text-sm font-medium">
          شهر الميزانية
          <input name="month" type="month" defaultValue={month} min="2000-01" max="2100-12" required
            className="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2" />
        </label>
        <button type="submit" className={button}>عرض الشهر</button>
      </form>
    </header>
    {params.month !== undefined && !validHouseholdBudgetMonth(params.month) &&
      <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">الشهر المحدد غير صالح، لذلك تم عرض الشهر الحالي.</p>}
    {data ? <BudgetDetails data={data} writeEnabled={writeEnabled} copyPreview={copyPreview} copyPreviewFailed={copyPreviewFailed} /> :
      <section role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-red-800">
        <h2 className="font-bold">تعذر تحميل بيانات الميزانية بأمان</h2>
        <p className="mt-2 text-sm">لم يتم عرض مبالغ بديلة أو إجراء أي تعديل. تحقق من اتصال الخدمة، ثم أعد المحاولة.</p>
        <Link href={path + "?month=" + month} className="mt-3 inline-block rounded-lg border border-red-300 bg-white px-4 py-2 text-sm">إعادة المحاولة</Link>
      </section>}
  </main>;
}
