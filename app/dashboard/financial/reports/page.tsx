import Link from "next/link";
import FinancialPrintButton from "./print-button";
import "./report-print.css";
import { redirect } from "next/navigation";
import {
  requireHouseholdFinancialAccess
} from "../../../../lib/household-financial-access";
import {
  getHouseholdFinancialReports,
  type FinancialReport
} from "../../../../lib/household-financial-reports";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const accountLabels: Record<string, string> = {
  asset: "الأصول",
  liability: "الالتزامات",
  equity: "صافي الأصول",
  income: "الإيرادات",
  expense: "المصروفات",
};

function AmountCard({
  label,
  value
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="report-amount rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-bold tabular-nums" dir="ltr">
        {value} <span className="text-sm">BHD</span>
      </p>
    </div>
  );
}

export default async function FinancialReportsPage() {
  try {
    await requireHouseholdFinancialAccess();
  } catch {
    redirect("/dashboard");
  }

  let report: FinancialReport | null = null;

  try {
    report = await getHouseholdFinancialReports();
  } catch {
    report = null;
  }

  return (
    <main dir="rtl" className="financial-report min-h-screen bg-slate-100 p-4 text-slate-900 md:p-8">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold">
          التقارير المالية
        </h1>

        <Link
          href="/dashboard/financial"
          className="report-no-print rounded-lg bg-slate-700 px-5 py-3 text-white"
        >
          العودة إلى الإدارة المالية
        </Link>
        {report && (
  <div className="report-no-print flex flex-wrap gap-3">
    <FinancialPrintButton />

    <a
      href="/api/household/financial/reports/export"
      className="rounded-lg bg-green-700 px-5 py-3 font-bold text-white"
    >
      تصدير إلى Excel
    </a>
  </div>
)}
      </header>

      <div className="report-print-only mb-4 hidden">
        <h2 className="text-xl font-bold">
          الإدارة المالية للمنزل
        </h2>
        <p>
          تاريخ إعداد التقرير:{" "}
          {new Intl.DateTimeFormat("ar-BH", {
            timeZone: "Asia/Bahrain",
            dateStyle: "long"
          }).format(new Date())}
        </p>
        <p>العملة: الدينار البحريني — ثلاث منازل عشرية</p>
      </div>

      <div className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-900">
        تقارير تراكمية للعرض فقط، تشمل جميع القيود المرحلة والقيود العكسية، وتستبعد المسودات والحركات الملغاة.
      </div>

      {!report ? (
        <p className="rounded-xl bg-white p-6 font-bold text-red-700">
          تعذر تحميل التقارير المالية.
        </p>
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2">
            <div className="report-amount rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-slate-500">
                إجمالي الحسابات المالية
              </p>
              <p className="mt-2 text-2xl font-bold">
                {report.accounts.length}
              </p>
            </div>

            <div className="report-amount rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-slate-500">
                إجمالي الحركات المرحلة
              </p>
              <p className="mt-2 text-2xl font-bold">
                {report.posted_transactions}
              </p>
            </div>
          </div>

          {report.posted_transactions === 0 && (
            <div className="mb-6 rounded-xl border border-blue-200 bg-blue-50 p-4 text-blue-800">
              لا توجد حركات مالية مرحلة حتى الآن.
            </div>
          )}

          <h2 className="mb-4 text-xl font-bold">
            المركز المالي التراكمي
          </h2>

          <div className="report-grid mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <AmountCard
              label="إجمالي الأصول"
              value={report.summary.assets}
            />
            <AmountCard
              label="إجمالي الالتزامات"
              value={report.summary.liabilities}
            />
            <AmountCard
              label="رصيد حسابات حقوق الملكية"
              value={report.summary.equity}
            />
            <AmountCard
              label="صافي الأصول"
              value={report.summary.net_assets}
            />
          </div>

          <h2 className="mb-4 text-xl font-bold">
            الإيرادات والمصروفات التراكمية
          </h2>

          <div className="report-grid mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <AmountCard
              label="إجمالي الإيرادات"
              value={report.summary.income}
            />
            <AmountCard
              label="إجمالي المصروفات"
              value={report.summary.expenses}
            />
            <AmountCard
              label="الفائض أو العجز"
              value={report.summary.surplus_or_deficit}
            />
          </div>

          <h2 className="mb-4 text-xl font-bold">
            ميزان المراجعة
          </h2>

          <div className="report-grid mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <AmountCard
              label="إجمالي الحركات المدينة"
              value={report.trial_balance.total_debit}
            />
            <AmountCard
              label="إجمالي الحركات الدائنة"
              value={report.trial_balance.total_credit}
            />
            <AmountCard
              label="فرق ميزان المراجعة"
              value={report.trial_balance.difference}
            />
            <AmountCard
              label="إجمالي الأرصدة المدينة"
              value={report.trial_balance.debit_balances}
            />
            <AmountCard
              label="إجمالي الأرصدة الدائنة"
              value={report.trial_balance.credit_balances}
            />
            <AmountCard
              label="فرق المعادلة المحاسبية"
              value={report.summary.accounting_difference}
            />
          </div>

          <div className={
            report.trial_balance.is_balanced
              ? "mb-8 rounded-xl border border-green-300 bg-green-50 p-4 font-bold text-green-800"
              : "mb-8 rounded-xl border border-red-300 bg-red-50 p-4 font-bold text-red-800"
          }>
            {report.trial_balance.is_balanced
              ? report.posted_transactions === 0 ? "ميزان المراجعة متوازن حسابيًا، ولا توجد قيود مرحلة." : "ميزان المراجعة متوازن حسابيًا."
              : "تنبيه: ميزان المراجعة غير متوازن."}
          </div>

          <h2 className="mb-4 text-xl font-bold">
            أرصدة الحسابات المالية
          </h2>

          <div className="overflow-x-auto rounded-xl bg-white shadow">
            <table className="w-full text-right tabular-nums">
              <thead className="bg-slate-800 text-white">
                <tr>
                  {[
                    "رمز الحساب",
                    "اسم الحساب",
                    "نوع الحساب",
                    "الحركات المدينة",
                    "الحركات الدائنة",
                    "الرصيد المدين",
                    "الرصيد الدائن",
                    "الحالة",
                  ].map(label => (
                    <th key={label} className="whitespace-nowrap p-4">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {report.accounts.map(account => (
                  <tr
                    key={account.id}
                    className="border-b hover:bg-slate-50"
                  >
                    <td className="p-4">
                      {account.account_code}
                    </td>
                    <td className="p-4 font-bold">
                      {account.account_name}
                    </td>
                    <td className="p-4">
                      {accountLabels[account.account_type]
                        ?? account.account_type}
                    </td>
                    <td className="p-4">
                      {account.debit}
                    </td>
                    <td className="p-4">
                      {account.credit}
                    </td>
                    <td className="p-4 font-bold">
                      {account.debit_balance}
                    </td>
                    <td className="p-4 font-bold">
                      {account.credit_balance}
                    </td>
                    <td className="p-4">
                      {account.active ? "نشط" : "غير نشط"}
                    </td>
                  </tr>
                ))}

                {report.accounts.length === 0 && (
                  <tr>
                    <td colSpan={8} className="p-10 text-center text-slate-500">
                      لا توجد حسابات مالية مسجلة.
                    </td>
                  </tr>
                )}
              </tbody>

              <tfoot className="bg-slate-200 font-bold">
                <tr>
                  <td colSpan={3} className="p-4">
                    الإجمالي (د.ب)
                  </td>
                  <td className="p-4">
                    {report.trial_balance.total_debit}
                  </td>
                  <td className="p-4">
                    {report.trial_balance.total_credit}
                  </td>
                  <td className="p-4">
                    {report.trial_balance.debit_balances}
                  </td>
                  <td className="p-4">
                    {report.trial_balance.credit_balances}
                  </td>
                  <td className="p-4">—</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      )}
    </main>
  );
}
