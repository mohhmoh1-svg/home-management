import Link from "next/link";
import PostingForm from "./posting-form";
import CorrectionForm from "./correction-form";
import {
  getHouseholdFinancialReadiness
} from "../../../../lib/household-financial-service";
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

export default async function FinancialTransactionsPage({
  searchParams
}: {
  searchParams: Promise<{ result?: string }>;
}) {
  try {
    await requireHouseholdFinancialAccess();
  } catch {
    redirect("/dashboard");
  }

  const params = await searchParams;

  let postingEnabled = false;
  let cancellationEnabled = false;
  let reversalEnabled = false;
  let financialToday = "";

  try {
    const { readiness } =
      await getHouseholdFinancialReadiness();

    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Bahrain",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(new Date());

    financialToday = today;

    const correctionReady =
      readiness.financial_execution_enabled === true &&
      process.env.HOUSEHOLD_FINANCIAL_OPERATIONS_ENABLED === "true" &&
      today >= "2026-12-20";

    cancellationEnabled =
      correctionReady &&
      process.env.HOUSEHOLD_CANCELLATION_ENABLED === "true";

    reversalEnabled =
      correctionReady &&
      process.env.HOUSEHOLD_REVERSAL_ENABLED === "true";

    postingEnabled =
      readiness.financial_execution_enabled === true &&
      process.env.HOUSEHOLD_FINANCIAL_OPERATIONS_ENABLED === "true" &&
      process.env.HOUSEHOLD_POSTING_ENABLED === "true" &&
      today >= "2026-12-20";

  } catch {
    postingEnabled = false;
    cancellationEnabled = false;
    reversalEnabled = false;
    financialToday = "";
  }

  const allowedPostingTypes = new Set([
    "opening_balance",
    "income",
    "expense",
    "transfer",
    "adjustment",
    "liability",
    "liability_payment"
  ]);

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
        {postingEnabled
          ? "الترحيل متاح للحركات المؤهلة بعد المراجعة والتأكيد."
          : "الترحيل المالي مغلق حاليًا. يمكن مراجعة الحركات والمسودات."}
        <div className="mt-2">
          الإلغاء: {cancellationEnabled ? "متاح" : "مغلق"}
          {" | "}
          العكس: {reversalEnabled ? "متاح" : "مغلق"}
        </div>
      </div>

      {params.result === "posted" && (
        <div className="mb-6 rounded-xl border border-green-300 bg-green-50 p-4 font-bold text-green-800">
          تم ترحيل الحركة المالية بنجاح.
        </div>
      )}

      {params.result === "failed" && (
        <div className="mb-6 rounded-xl border border-red-300 bg-red-50 p-4 font-bold text-red-800">
          لم يتم تأكيد نجاح الترحيل. راجع حالة الحركة قبل إعادة المحاولة.
        </div>
      )}

      {params.result === "cancelled" && (
        <div className="mb-6 rounded-xl bg-green-50 p-4 font-bold text-green-800">
          تم إلغاء المسودة مع حفظ السجل التاريخي.
        </div>
      )}

      {params.result === "reversed" && (
        <div className="mb-6 rounded-xl bg-green-50 p-4 font-bold text-green-800">
          تم إنشاء وترحيل القيد العكسي بنجاح.
        </div>
      )}

      {params.result === "correction_failed" && (
        <div className="mb-6 rounded-xl bg-red-50 p-4 font-bold text-red-800">
          لم يتم تأكيد نجاح العملية. راجع حالة الحركة قبل إعادة المحاولة.
        </div>
      )}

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
                    "الإجراءات",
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

                    <td className="p-4">
                      {transaction.status === "draft" &&
                       transaction.is_balanced &&
                       !transaction.is_reversed &&
                       allowedPostingTypes.has(
                         transaction.transaction_type
                       ) ? (
                        <PostingForm
                          id={transaction.id}
                          number={transaction.transaction_no}
                          amount={transaction.total_debit}
                          enabled={postingEnabled}
                        />
                      ) : (
                        null
                      )}
                      {transaction.status === "draft" &&
                       !transaction.is_reversed &&
                       allowedPostingTypes.has(transaction.transaction_type) && (
                        <CorrectionForm
                          id={transaction.id}
                          number={transaction.transaction_no}
                          amount={transaction.total_debit}
                          date={transaction.transaction_date}
                          today={financialToday}
                          enabled={cancellationEnabled}
                          mode="cancel"
                          recognition={
                            transaction.liability_operation === "opening_balance" ||
                            transaction.liability_operation === "recognition"
                          }
                          liabilityName={transaction.liability_name}
                        />
                      )}

                      {transaction.status === "posted" &&
                       transaction.is_balanced &&
                       !transaction.is_reversed &&
                       !transaction.reversal_of_id &&
                       allowedPostingTypes.has(transaction.transaction_type) && (
                        <CorrectionForm
                          id={transaction.id}
                          number={transaction.transaction_no}
                          amount={transaction.total_debit}
                          date={transaction.transaction_date}
                          today={financialToday}
                          enabled={reversalEnabled}
                          mode="reverse"
                          recognition={
                            transaction.liability_operation === "opening_balance" ||
                            transaction.liability_operation === "recognition"
                          }
                          liabilityName={transaction.liability_name}
                        />
                      )}
                    </td>
                  </tr>
                ))}

                {transactions.length === 0 && (
                  <tr>
                    <td colSpan={12} className="p-10 text-center text-slate-500">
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