import Link from "next/link";
import { redirect } from "next/navigation";
import {
  requireHouseholdFinancialAccess
} from "../../../../lib/household-financial-access";
import {
  listHouseholdOpeningBalances,
  type OpeningBalance
} from "../../../../lib/household-financial-opening-balances";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const statusLabels: Record<string, string> = {
  draft: "مسودة",
  posted: "مرحل",
  cancelled: "ملغى",
  reversed: "معكوس",
};

const accountLabels: Record<string, string> = {
  asset: "أصول",
  liability: "التزامات",
};

export default async function OpeningBalancesPage() {
  try {
    await requireHouseholdFinancialAccess();
  } catch {
    redirect("/dashboard");
  }

  let balances: OpeningBalance[] = [];
  let loaded = false;

  try {
    balances = await listHouseholdOpeningBalances();
    loaded = true;
  } catch {
    loaded = false;
  }

  const summary = [
    {
      label: "إجمالي الأرصدة",
      value: balances.length,
    },
    {
      label: "المسودات",
      value: balances.filter(
        b => b.status === "draft"
      ).length,
    },
    {
      label: "المرحلة غير المعكوسة",
      value: balances.filter(
        b => b.status === "posted" && !b.is_reversed
      ).length,
    },
    {
      label: "الأرصدة المعكوسة",
      value: balances.filter(
        b => b.is_reversed
      ).length,
    },
  ];

  return (
    <main dir="rtl" className="min-h-screen bg-slate-100 p-8 text-slate-900">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold">
          الأرصدة الافتتاحية
        </h1>

        <Link
          href="/dashboard/financial"
          className="rounded-lg bg-slate-700 px-5 py-3 text-white"
        >
          العودة إلى الإدارة المالية
        </Link>
      </header>

      <div className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-900">
        عرض الأرصدة الافتتاحية فقط. الإنشاء والترحيل والإلغاء والعكس غير متاحة حاليًا.
      </div>

      {!loaded ? (
        <p className="rounded-xl bg-white p-6 font-bold text-red-700">
          تعذر تحميل الأرصدة الافتتاحية.
        </p>
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
                    "الحساب",
                    "نوع الحساب",
                    "الفترة المالية",
                    "المبلغ (د.ب)",
                    "مدين",
                    "دائن",
                    "البيان",
                    "الحالة",
                  ].map(label => (
                    <th key={label} className="whitespace-nowrap p-4">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {balances.map(balance => (
                  <tr
                    key={`${balance.id}-${balance.account_code}`}
                    className="border-b hover:bg-slate-50"
                  >
                    <td className="p-4 text-xs">
                      {balance.transaction_no}
                    </td>
                    <td className="p-4">
                      {balance.transaction_date}
                    </td>
                    <td className="p-4 font-bold">
                      {balance.account_code} - {balance.account_name}
                    </td>
                    <td className="p-4">
                      {accountLabels[balance.account_type] ?? balance.account_type}
                    </td>
                    <td className="p-4">
                      {balance.period_name}
                    </td>
                    <td className="p-4 font-bold">
                      {balance.amount}
                    </td>
                    <td className="p-4">
                      {balance.debit_amount}
                    </td>
                    <td className="p-4">
                      {balance.credit_amount}
                    </td>
                    <td className="p-4">
                      {balance.description}
                    </td>
                    <td className="p-4 font-bold">
                      {balance.is_reversed
                        ? "معكوس"
                        : statusLabels[balance.status] ?? balance.status}
                    </td>
                  </tr>
                ))}

                {balances.length === 0 && (
                  <tr>
                    <td colSpan={10} className="p-10 text-center text-slate-500">
                      لا توجد أرصدة افتتاحية مسجلة حتى الآن.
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