import Link from "next/link";
import { redirect } from "next/navigation";
import {
  requireHouseholdFinancialAccess
} from "../../../../lib/household-financial-access";
import {
  listHouseholdFinancialTransactions,
  type FinancialTransaction
} from "../../../../lib/household-financial-transactions";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const typeLabels: Record<string, string> = {
  opening_balance: "رصيد افتتاحي",
  income: "إيراد",
  expense: "مصروف",
  transfer: "تحويل",
  liability: "التزام",
  liability_payment: "سداد التزام",
  adjustment: "تسوية",
  reversal: "قيد عكسي",
};

const statusLabels: Record<string, string> = {
  draft: "مسودة",
  posted: "مرحل",
  cancelled: "ملغى",
};

export default async function FinancialTransactionsPage() {
  try {
    await requireHouseholdFinancialAccess();
  } catch {
    redirect("/dashboard");
  }

  let transactions: FinancialTransaction[] = [];
  let loaded = false;

  try {
    transactions = await listHouseholdFinancialTransactions();
    loaded = true;
  } catch {
    loaded = false;
  }

  const unbalancedPosted = transactions.filter(
    t => t.status === "posted" && !t.is_balanced
  ).length;

  const summary = [
    {
      label: "إجمالي الحركات",
      value: transactions.length,
    },
    {
      label: "المسودات",
      value: transactions.filter(
        t => t.status === "draft"
      ).length,
    },
    {
      label: "المرحلة غير المعكوسة",
      value: transactions.filter(
        t => t.status === "posted" && !t.is_reversed
      ).length,
    },
    {
      label: "الحركات المعكوسة",
      value: transactions.filter(
        t => t.is_reversed
      ).length,
    },
    {
      label: "الحركات الملغاة",
      value: transactions.filter(
        t => t.status === "cancelled"
      ).length,
    },
    {
      label: "المرحلة غير المتوازنة",
      value: unbalancedPosted,
    },
  ];

  return (
    <main dir="rtl" className="min-h-screen bg-slate-100 p-8 text-slate-900">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold">
          الحركات المالية
        </h1>

        <Link
          href="/dashboard/financial"
          className="rounded-lg bg-slate-700 px-5 py-3 text-white"
        >
          العودة إلى الإدارة المالية
        </Link>
      </header>

      <div className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-900">
        عرض الحركات المالية فقط. التسجيل والترحيل والإلغاء والعكس غير متاحة حاليًا.
      </div>

      {!loaded ? (
        <p className="rounded-xl bg-white p-6 font-bold text-red-700">
          تعذر تحميل الحركات المالية.
        </p>
      ) : (
        <>
          {unbalancedPosted > 0 && (
            <div className="mb-6 rounded-xl border border-red-300 bg-red-50 p-4 font-bold text-red-700">
              تنبيه: توجد حركات مالية مرحلة غير متوازنة تستوجب المراجعة.
            </div>
          )}

          <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {summary.map(item => (
              <div key={item.label} className="rounded-xl bg-white p-5 shadow">
                <p className="text-slate-500">
                  {item.label}
                </p>
                <p className="mt-2 text-2xl font-bold">
                  {item.value}
                </p>
              </div>
            ))}
          </div>

          <div className="overflow-x-auto rounded-xl bg-white shadow">
            <table className="w-full text-right">
              <thead className="bg-slate-800 text-white">
                <tr>
                  {[
                    "رقم الحركة",
                    "التاريخ",
                    "نوع الحركة",
                    "الفترة المالية",
                    "البيان",
                    "الرقم المرجعي",
                    "المدين (د.ب)",
                    "الدائن (د.ب)",
                    "عدد البنود",
                    "التوازن",
                    "الحالة",
                  ].map(label => (
                    <th key={label} className="whitespace-nowrap p-4">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {transactions.map(transaction => (
                  <tr
                    key={transaction.id}
                    className="border-b hover:bg-slate-50"
                  >
                    <td className="p-4 text-xs">
                      {transaction.transaction_no}
                    </td>
                    <td className="p-4">
                      {transaction.transaction_date}
                    </td>
                    <td className="p-4 font-bold">
                      {typeLabels[transaction.transaction_type]
                        ?? transaction.transaction_type}
                    </td>
                    <td className="p-4">
                      {transaction.period_name}
                    </td>
                    <td className="p-4">
                      {transaction.description}
                    </td>
                    <td className="p-4">
                      {transaction.reference_no ?? "—"}
                    </td>
                    <td className="p-4 font-bold">
                      {transaction.total_debit}
                    </td>
                    <td className="p-4 font-bold">
                      {transaction.total_credit}
                    </td>
                    <td className="p-4">
                      {transaction.entry_count}
                    </td>
                    <td className={
                      transaction.is_balanced
                        ? "p-4 font-bold text-green-700"
                        : "p-4 font-bold text-red-700"
                    }>
                      {transaction.is_balanced
                        ? "متوازن"
                        : "غير متوازن"}
                    </td>
                    <td className="p-4 font-bold">
                      {transaction.is_reversed
                        ? "معكوس"
                        : statusLabels[transaction.status]
                          ?? transaction.status}
                    </td>
                  </tr>
                ))}

                {transactions.length === 0 && (
                  <tr>
                    <td colSpan={11} className="p-10 text-center text-slate-500">
                      لا توجد حركات مالية مسجلة حتى الآن.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </main>
  );
}