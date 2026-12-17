import HouseholdActionDialog from "../HouseholdActionDialog";

import {
  FinancialFilterPanel,
  filterMovements,
  sumFinancialAmounts,
  type FinancialFilters
} from "../financial-movement-filters";

import Link from "next/link";
import { redirect } from "next/navigation";

import { requireHouseholdFinancialAccess } from "../../../../lib/household-financial-access";
import { getHouseholdFinancialReadiness } from "../../../../lib/household-financial-service";
import { listHouseholdFinancialAccounts } from "../../../../lib/household-financial-accounts";

import {
  listHouseholdAdjustments,
  listAdjustmentCategories
} from "../../../../lib/household-financial-adjustments";

import AdjustmentForm from "./adjustment-form";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const path = "/dashboard/financial/adjustments";

const statuses: Record<string, string> = {
  draft: "مسودة",
  posted: "مرحلة",
  cancelled: "ملغاة"
};

export default async function AdjustmentsPage({
  searchParams
}: {
  searchParams: Promise<FinancialFilters & {
    edit?: string;
    result?: string;
  }>;
}) {
  try {
    await requireHouseholdFinancialAccess();
  } catch {
    redirect("/dashboard");
  }

  const params = await searchParams;

  const data = await Promise.all([
    getHouseholdFinancialReadiness(),
    listHouseholdAdjustments(),
    listHouseholdFinancialAccounts(),
    listAdjustmentCategories()
  ]).catch(() => null);

  if (!data) {
    return (
      <main dir="rtl" className="p-8">
        <Link href="/dashboard/financial">العودة للإدارة المالية</Link>
        <p className="mt-6 text-red-700">
          تعذر تحميل بيانات التسويات المالية.
        </p>
      </main>
    );
  }

  const [{ readiness }, adjustments, allAccounts, categories] = data;

  const accounts = allAccounts.filter(a =>
    a.active &&
    !a.is_system &&
    ["asset", "income", "expense"].includes(a.account_type) &&
    !allAccounts.some(child => child.parent_id === a.id)
  );

  const locked =
    readiness.financial_execution_enabled === false;

  const operationsEnabled =
    process.env.HOUSEHOLD_FINANCIAL_OPERATIONS_ENABLED === "true";

  const createEnabled =
    operationsEnabled &&
    process.env.HOUSEHOLD_ADJUSTMENT_CREATION_ENABLED === "true";

  const updateEnabled =
    operationsEnabled &&
    process.env.HOUSEHOLD_ADJUSTMENT_UPDATE_ENABLED === "true";

  const selected = adjustments.find(a =>
    a.id === params.edit &&
    a.status === "draft" &&
    !a.is_reversed
  );

  const filters = filterMovements(
    adjustments,
    params,
    adjustment => [
      adjustment.period_name,
      adjustment.reason,
      ...adjustment.entries.map(entry => [
        entry.account_code,
        entry.account_name,
        entry.category_name
      ].join(" "))
    ].join(" ")
  );

  const filteredAdjustments = filters.filtered;

  const debitTotal = sumFinancialAmounts(
    filteredAdjustments.map(a => a.total_debit)
  );

  const creditTotal = sumFinancialAmounts(
    filteredAdjustments.map(a => a.total_credit)
  );

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bahrain",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());

  return (
    <main dir="rtl" className="min-h-screen bg-slate-100 p-8 text-slate-900">

      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">
            إدارة التسويات المالية
          </h1>
          <p className="mt-2 text-slate-600">
            الصلاحية: المدير العام
          </p>
        </div>

        <Link
          href="/dashboard/financial"
          className="rounded-lg bg-slate-700 px-5 py-3 text-white"
        >
          العودة للإدارة المالية
        </Link>
      </header>

      <div className="mb-6 grid gap-4 md:grid-cols-4">
        {[
          ["إجمالي التسويات", adjustments.length],
          ["المسودات", adjustments.filter(a => a.status === "draft").length],
          ["القيود غير المتوازنة", adjustments.filter(a => !a.is_balanced).length],
          ["التنفيذ المالي", locked ? "مغلق" : "مفعل في قاعدة البيانات"]
        ].map(([label, value]) => (
          <section key={label} className="rounded-xl bg-white p-5 shadow">
            <p className="text-slate-500">{label}</p>
            <p className="mt-2 text-2xl font-bold">{value}</p>
          </section>
        ))}
      </div>

      <div className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4">
        إنشاء وتعديل التسويات يتمان على المسودات فقط.
        الترحيل والإلغاء والعكس من صفحة الحركات المالية وفق الصلاحيات.
      </div>

      {params.result === "saved" && (
        <p className="mb-6 rounded-lg bg-green-100 p-4 text-green-800">
          تم حفظ مسودة التسوية بنجاح.
        </p>
      )}

      {params.result === "failed" && (
        <p className="mb-6 rounded-lg bg-red-100 p-4 text-red-800">
          تعذر حفظ التسوية. تحقق من البيانات والصلاحيات والفترة المالية.
        </p>
      )}

      <section className="mb-6 rounded-xl bg-white p-6 shadow">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-xl font-bold">
            {selected ? "تعديل مسودة التسوية" : "إنشاء تسوية جديدة"}
          </h2>

          {selected && (
            <Link href={path} className="text-blue-700">
              العودة إلى الإنشاء
            </Link>
          )}
        </div>

        <HouseholdActionDialog key={selected?.id ?? "new"} title={selected ? "تعديل مسودة التسوية" : "إنشاء تسوية جديدة"} size="wide" defaultOpen={!!selected && updateEnabled} disabled={selected ? !updateEnabled : !createEnabled}>
          <AdjustmentForm
          key={selected?.id ?? "new"}
          accounts={accounts}
          categories={categories.filter(c => c.active)}
          adjustment={selected}
          enabled={selected ? updateEnabled : createEnabled}
          today={today}
        />
        </HouseholdActionDialog>
      </section>

      <section className="rounded-xl bg-white p-6 shadow">
        <h2 className="mb-5 text-xl font-bold">
          التسويات المسجلة
        </h2>

        <FinancialFilterPanel
          path={path}
          filters={filters}
          count={filteredAdjustments.length}
          totalCount={adjustments.length}
          totals={[
            {
              label: "إجمالي المدين ضمن النتائج",
              value: debitTotal === "غير متاح"
                ? debitTotal : debitTotal + " د.ب"
            },
            {
              label: "إجمالي الدائن ضمن النتائج",
              value: creditTotal === "غير متاح"
                ? creditTotal : creditTotal + " د.ب"
            }
          ]}
        />

        {filteredAdjustments.length === 0 ? (
          <p className="text-slate-500">
            {adjustments.length === 0
      ? "لا توجد تسويات مالية مسجلة."
      : "لا توجد تسويات مطابقة لمعايير البحث."}
          </p>
        ) : (
          <div className="space-y-4">
            {filteredAdjustments.map(a => (
              <details key={a.id} className="rounded-lg border p-4">
                <summary className="cursor-pointer font-semibold">
                  {a.transaction_date} — {a.description}
                  {" — "}
                  {a.is_reversed ? "معكوسة" : statuses[a.status] ?? a.status}
                </summary>

                <div className="mt-4 space-y-2 text-sm">
                  <p>رقم التسوية: {a.transaction_no}</p>
                  <p>الفترة المالية: {a.period_name}</p>
                  <p>المرجع: {a.reference_no ?? "-"}</p>
                  <p>آخر سبب مسجل: {a.reason ?? "-"}</p>
                  <p>عدد القيود: {a.entry_count}</p>
                  <p>إجمالي المدين: {a.total_debit} د.ب</p>
                  <p>إجمالي الدائن: {a.total_credit} د.ب</p>
                  <p className={a.is_balanced ? "text-green-700" : "text-red-700"}>
                    {a.is_balanced ? "متوازنة" : "غير متوازنة"}
                  </p>

                  <div className="overflow-x-auto">
                    <table className="w-full text-right">
                      <thead className="bg-slate-100">
                        <tr>
                          {["الحساب", "التصنيف", "مدين", "دائن"]
                            .map(label => (
                              <th key={label} className="p-3">{label}</th>
                            ))}
                        </tr>
                      </thead>

                      <tbody>
                        {a.entries.map((e, i) => (
                          <tr key={i} className="border-b">
                            <td className="p-3">
                              {e.account_code} - {e.account_name}
                            </td>
                            <td className="p-3">{e.category_name ?? "-"}</td>
                            <td className="p-3">{e.debit_amount}</td>
                            <td className="p-3">{e.credit_amount}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {a.status === "draft" && !a.is_reversed && (
                    <Link
                      href={path + "?edit=" + a.id}
                      className="inline-block rounded-lg bg-blue-700 px-4 py-2 text-white"
                    >
                      عرض وتعديل المسودة
                    </Link>
                  )}
                </div>
              </details>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
