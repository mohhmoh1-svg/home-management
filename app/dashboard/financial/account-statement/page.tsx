import Link from "next/link";
import { redirect } from "next/navigation";

import {
  requireHouseholdFinancialAccess
} from "../../../../lib/household-financial-access";

import {
  listHouseholdFinancialAccounts
} from "../../../../lib/household-financial-accounts";

import {
  getHouseholdAccountStatement,
  validStatementParameters,
  statementToday,
  type AccountStatement
} from "../../../../lib/household-financial-account-statement";

import StatementPrintButton from "./print-button";
import "./statement-print.css";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const path = "/dashboard/financial/account-statement";

const types: Record<string, string> = {
  opening_balance: "رصيد افتتاحي",
  income: "إيراد",
  expense: "مصروف",
  transfer: "تحويل",
  liability: "إثبات التزام",
  liability_payment: "سداد التزام",
  adjustment: "تسوية",
  reversal: "قيد عكسي"
};

const field = "mt-2 w-full rounded-lg border p-3";

export default async function AccountStatementPage({
  searchParams
}: {
  searchParams: Promise<{
    account?: string;
    from?: string;
    to?: string;
  }>;
}) {
  try {
    await requireHouseholdFinancialAccess();
  } catch {
    redirect("/dashboard");
  }

  const params = await searchParams;
  const today = statementToday();

  const accountId = typeof params.account === "string"
    ? params.account : "";

  const from = typeof params.from === "string"
    ? params.from : today.slice(0, 4) + "-01-01";

  const to = typeof params.to === "string"
    ? params.to : today;

  const accounts =
    await listHouseholdFinancialAccounts().catch(() => null);

  if (!accounts) {
    return (
      <main dir="rtl" className="p-8 text-red-700">
        تعذر تحميل الحسابات المالية.
      </main>
    );
  }

  const eligible = accounts.filter(a =>
    (!a.is_system || a.account_code === "3100") &&
    !accounts.some(child => child.parent_id === a.id)
  ).sort((a, b) =>
    a.account_code.localeCompare(b.account_code)
  );

  let statement: AccountStatement | null = null;
  let error = "";

  if (accountId) {
    if (
      !eligible.some(a => a.id === accountId) ||
      !validStatementParameters(accountId, from, to)
    ) {
      error = "يرجى التحقق من الحساب والفترة الزمنية.";
    } else {
      try {
        statement = await getHouseholdAccountStatement(
          accountId, from, to
        );
      } catch {
        error = "تعذر تحميل كشف الحساب المالي.";
      }
    }
  }

  const exportQuery = new URLSearchParams({
    account: accountId,
    from,
    to
  }).toString();

  return (
    <main dir="rtl"
      className="account-statement min-h-screen bg-slate-100 p-8 text-slate-900">

      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">
            كشف الحساب المالي
          </h1>
          <p className="mt-2 text-slate-600">
            الإدارة المالية المنزلية — الدينار البحريني
          </p>
        </div>

        <Link href="/dashboard/financial/accounts"
          className="statement-no-print rounded-lg bg-slate-700 px-5 py-3 text-white">
          العودة إلى الحسابات
        </Link>
      </header>

      <section className="statement-no-print mb-6 rounded-xl bg-white p-6 shadow">
        <form method="get" action={path}
          className="grid gap-4 md:grid-cols-4">

          <label>
            الحساب المالي
            <select name="account" required
              defaultValue={accountId} className={field}>
              <option value="">اختر الحساب</option>

              {eligible.map(a => (
                <option key={a.id} value={a.id}>
                  {a.account_code} - {a.account_name}
                  {!a.active ? " (غير نشط)" : ""}
                </option>
              ))}
            </select>
          </label>

          <label>
            من تاريخ
            <input type="date" name="from" required
              max={today} defaultValue={from}
              className={field} />
          </label>

          <label>
            إلى تاريخ
            <input type="date" name="to" required
              max={today} defaultValue={to}
              className={field} />
          </label>

          <div className="flex items-end">
            <button type="submit"
              className="rounded-lg bg-blue-700 px-6 py-3 text-white">
              عرض كشف الحساب
            </button>
          </div>
        </form>
      </section>

      {error && (
        <p className="rounded-lg bg-red-100 p-4 text-red-800">
          {error}
        </p>
      )}

      {!accountId && (
        <p className="rounded-xl bg-white p-6">
          اختر الحساب والفترة المطلوبة لعرض الكشف.
        </p>
      )}

      {statement && (
        <>
          <section className="statement-summary mb-6 rounded-xl bg-white p-6 shadow">
            <h2 className="text-2xl font-bold">
              {statement.account_code} — {statement.account_name}
            </h2>

            <p className="mt-2">
              الفترة: {statement.from_date} إلى {statement.to_date}
            </p>

            <p className="mt-2">
              طبيعة الحساب:
              {" "}
              {statement.normal_balance === "debit" ? "مدين" : "دائن"}
              {" — "}
              {statement.account_active ? "نشط" : "غير نشط"}
            </p>

            <p className="mt-2 text-sm text-slate-600">
              تاريخ إعداد الكشف: {today}
            </p>

            <div className="mt-5 grid gap-4 md:grid-cols-4">
              {[
                ["الرصيد السابق", statement.opening_balance],
                ["إجمالي المدين", statement.total_debit],
                ["إجمالي الدائن", statement.total_credit],
                ["الرصيد الختامي", statement.closing_balance]
              ].map(([label, value]) => (
                <div key={label}
                  className="rounded-lg border bg-slate-50 p-4">
                  <p>{label}</p>
                  <p dir="ltr" className="mt-2 text-right text-xl font-bold tabular-nums">
                    {value}
                  </p>
                  <p className="text-sm">د.ب</p>
                </div>
              ))}
            </div>

            <p className="mt-4 text-sm text-slate-600">
              الرصيد الموجب يوافق طبيعة الحساب،
              والرصيد السالب يعاكسها.
              يشمل الكشف الحركات المرحلة والقيود العكسية فقط.
            </p>

            <div className="statement-no-print mt-5 flex flex-wrap gap-3">
              <StatementPrintButton />

              <a href={
                "/api/household/financial/account-statement/export?" +
                exportQuery
              } className="rounded-lg bg-green-700 px-5 py-3 text-white">
                تصدير إلى Excel
              </a>
            </div>
          </section>

          <section className="rounded-xl bg-white p-6 shadow">
            <h2 className="mb-4 text-xl font-bold">
              تفاصيل الحركات — {statement.transaction_count} حركة
            </h2>

            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm">
                <thead className="bg-slate-200">
                  <tr>
                    {[
                      "التاريخ", "رقم الحركة", "النوع",
                      "البيان", "المرجع", "مدين",
                      "دائن", "الرصيد التراكمي"
                    ].map(label => (
                      <th key={label} className="p-3">{label}</th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  <tr className="border-b bg-slate-50 font-bold">
                    <td colSpan={7} className="p-3">
                      الرصيد السابق للفترة
                    </td>
                    <td dir="ltr" className="p-3 text-right">
                      {statement.opening_balance}
                    </td>
                  </tr>

                  {statement.transactions.map(row => (
                    <tr key={row.transaction_id} className="border-b">
                      <td className="p-3">{row.transaction_date}</td>
                      <td className="p-3">{row.transaction_no}</td>
                      <td className="p-3">
                        {types[row.transaction_type] ?? row.transaction_type}
                      </td>
                      <td className="p-3">{row.description}</td>
                      <td className="p-3">{row.reference_no ?? "-"}</td>
                      <td dir="ltr" className="p-3 text-right">
                        {row.debit}
                      </td>
                      <td dir="ltr" className="p-3 text-right">
                        {row.credit}
                      </td>
                      <td dir="ltr" className="p-3 text-right font-bold">
                        {row.running_balance}
                      </td>
                    </tr>
                  ))}

                  {statement.transactions.length === 0 && (
                    <tr>
                      <td colSpan={8} className="p-6 text-center text-slate-500">
                        لا توجد حركات مرحلة خلال الفترة المحددة.
                      </td>
                    </tr>
                  )}
                </tbody>

                <tfoot className="bg-slate-200 font-bold">
                  <tr>
                    <td colSpan={5} className="p-3">الإجماليات</td>
                    <td dir="ltr" className="p-3 text-right">
                      {statement.total_debit}
                    </td>
                    <td dir="ltr" className="p-3 text-right">
                      {statement.total_credit}
                    </td>
                    <td dir="ltr" className="p-3 text-right">
                      {statement.closing_balance}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>
        </>
      )}
    </main>
  );
}
