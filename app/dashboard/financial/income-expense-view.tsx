import IncomeExpenseForm from "./income-expense-form";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  requireHouseholdFinancialAccess
} from "../../../lib/household-financial-access";
import {
  listHouseholdIncomeExpense,
  listHouseholdIncomeExpenseDraftDetails,
  type IncomeExpenseDraftDetails,
  type IncomeExpenseType,
  type IncomeExpenseEntry
} from "../../../lib/household-financial-income-expense";

const statusLabels: Record<string, string> = {
  draft: "مسودة",
  posted: "مرحل",
  cancelled: "ملغى",
};

export default async function IncomeExpenseView({
  type,
  result
}: {
  type: IncomeExpenseType;
  result?: string;
}) {
  try {
    await requireHouseholdFinancialAccess();
  } catch {
    redirect("/dashboard");
  }

  const title =
    type === "income" ? "الإيرادات" : "المصروفات";

  let entries: IncomeExpenseEntry[] = [];
  let loaded = false;

  try {
    entries = await listHouseholdIncomeExpense(type);
    loaded = true;
  } catch {
    loaded = false;
  }

  let draftDetails: IncomeExpenseDraftDetails[] = [];
  let detailsLoaded = false;

  if (loaded) {
    try {
      draftDetails = await listHouseholdIncomeExpenseDraftDetails(type);
      detailsLoaded = true;
    } catch {
      detailsLoaded = false;
    }
  }

  const drafts = entries.flatMap(entry => {
    const detail = draftDetails.find(
      item => item.transaction_id === entry.id
    );

    return entry.status === "draft" &&
      !entry.is_reversed &&
      detail
      ? [{ ...entry, ...detail }]
      : [];
  });

  const summary = [
    {
      label: "إجمالي البنود",
      value: entries.length,
    },
    {
      label: "المسودات",
      value: entries.filter(
        e => e.status === "draft"
      ).length,
    },
    {
      label: "المرحلة غير المعكوسة",
      value: entries.filter(
        e => e.status === "posted" && !e.is_reversed
      ).length,
    },
    {
      label: "البنود المعكوسة",
      value: entries.filter(
        e => e.is_reversed
      ).length,
    },
    {
      label: "البنود الملغاة",
      value: entries.filter(
        e => e.status === "cancelled"
      ).length,
    },
  ];

  return (
    <main dir="rtl" className="min-h-screen bg-slate-100 p-8 text-slate-900">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold">
          إدارة {title}
        </h1>

        <Link
          href="/dashboard/financial"
          className="rounded-lg bg-slate-700 px-5 py-3 text-white"
        >
          العودة إلى الإدارة المالية
        </Link>
      </header>

      <div className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-900">
        الترحيل والإلغاء والعكس المالي غير متاحة حاليًا.
      </div>

      {loaded && <IncomeExpenseForm type={type} result={result} />}

       {loaded && !detailsLoaded && (
         <p className="mb-6 rounded-xl bg-red-100 p-4 text-red-800">
           تعذر تحميل بيانات تعديل المسودات.
         </p>
       )}

       {loaded && detailsLoaded && (
         <section className="mb-6 rounded-xl bg-white p-6 shadow">
           <h2 className="mb-4 text-xl font-bold">
             تعديل المسودات المالية
           </h2>

           {drafts.length === 0 ? (
             <p className="text-slate-500">
               لا توجد مسودات متاحة للتعديل.
             </p>
           ) : drafts.map(draft => (
             <details
               key={draft.transaction_id}
               className="mb-3 rounded-lg border p-4"
             >
               <summary className="cursor-pointer font-bold text-blue-800">
                 تعديل: {draft.transaction_no} - {draft.amount} د.ب
               </summary>

               <IncomeExpenseForm
                 type={type}
                 draft={draft}
               />
             </details>
           ))}
         </section>
       )}

      {!loaded ? (
        <p className="rounded-xl bg-white p-6 font-bold text-red-700">
          تعذر تحميل {title}.
        </p>
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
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
                    "الفترة المالية",
                    "الحساب",
                    "التصنيف",
                    "المبلغ (د.ب)",
                    "البيان",
                    "الرقم المرجعي",
                    "الحالة",
                  ].map(label => (
                    <th key={label} className="whitespace-nowrap p-4">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {entries.map(entry => (
                  <tr
                    key={entry.entry_id}
                    className="border-b hover:bg-slate-50"
                  >
                    <td className="p-4 text-xs">
                      {entry.transaction_no}
                    </td>
                    <td className="p-4">
                      {entry.transaction_date}
                    </td>
                    <td className="p-4">
                      {entry.period_name}
                    </td>
                    <td className="p-4 font-bold">
                      {entry.account_code} - {entry.account_name}
                    </td>
                    <td className="p-4">
                      {entry.category_name ?? "—"}
                    </td>
                    <td className="p-4 font-bold">
                      {entry.amount}
                    </td>
                    <td className="p-4">
                      {entry.description}
                    </td>
                    <td className="p-4">
                      {entry.reference_no ?? "—"}
                    </td>
                    <td className="p-4 font-bold">
                      {entry.is_reversed
                        ? "معكوس"
                        : statusLabels[entry.status] ?? entry.status}
                    </td>
                  </tr>
                ))}

                {entries.length === 0 && (
                  <tr>
                    <td colSpan={9} className="p-10 text-center text-slate-500">
                      لا توجد بنود {title} مسجلة حتى الآن.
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