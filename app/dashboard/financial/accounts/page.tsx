import Link from "next/link";
import { redirect } from "next/navigation";
import {
  requireHouseholdFinancialAccess
} from "../../../../lib/household-financial-access";
import {
  listHouseholdFinancialAccounts,
  type FinancialAccount
} from "../../../../lib/household-financial-accounts";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const accountLabels: Record<string, string> = {
  asset: "الأصول",
  liability: "الالتزامات",
  equity: "صافي الأصول",
  income: "الإيرادات",
  expense: "المصروفات",
  other_asset: "أصول أخرى",
  cash: "النقدية",
  bank: "الحسابات البنكية",
  wallet: "المحافظ الإلكترونية",
  receivable: "الذمم المدينة",
  other_liability: "التزامات أخرى",
  payable: "الذمم الدائنة",
  loan: "القروض والأقساط",
  other_equity: "صافي أصول أخرى",
  opening_equity: "مقابل الأرصدة الافتتاحية",
};

export default async function FinancialAccountsPage() {
  try {
    await requireHouseholdFinancialAccess();
  } catch {
    redirect("/dashboard");
  }

  let accounts: FinancialAccount[] = [];
  let loaded = false;

  try {
    accounts = await listHouseholdFinancialAccounts();
    loaded = true;
  } catch {
    loaded = false;
  }

  const active = accounts.filter(a => a.active).length;
  const system = accounts.filter(a => a.is_system).length;

  const names = new Map(
    accounts.map(a => [a.id, a.account_name])
  );

  return (
    <main dir="rtl" className="min-h-screen bg-slate-100 p-8 text-slate-900">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold">
          الحسابات المالية
        </h1>

        <Link
          href="/dashboard/financial"
          className="rounded-lg bg-slate-700 px-5 py-3 text-white"
        >
          العودة إلى الإدارة المالية
        </Link>
      </header>

      <div className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-900">
        عرض الحسابات فقط. لا تتوفر عمليات إنشاء أو تعديل أو حذف.
      </div>

      {!loaded ? (
        <p className="rounded-xl bg-white p-6 font-bold text-red-700">
          تعذر تحميل الحسابات المالية.
        </p>
      ) : (
        <>
          <div className="mb-6 grid gap-4 md:grid-cols-4">
            {[
              ["إجمالي الحسابات", accounts.length],
              ["الحسابات النشطة", active],
              ["الحسابات غير النشطة", accounts.length - active],
              ["حسابات النظام", system],
            ].map(([label, value]) => (
              <section key={label} className="rounded-xl bg-white p-5 shadow">
                <p className="text-slate-500">{label}</p>
                <p className="mt-2 text-2xl font-bold">{value}</p>
              </section>
            ))}
          </div>

          <div className="overflow-x-auto rounded-xl bg-white shadow">
            <table className="w-full text-right">
              <thead className="bg-slate-800 text-white">
                <tr>
                  {[
                    "الرمز",
                    "اسم الحساب",
                    "النوع",
                    "النوع الفرعي",
                    "الحساب الرئيسي",
                    "الحالة",
                    "المصدر",
                  ].map(label => (
                    <th key={label} className="p-4">{label}</th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {accounts.map(account => (
                  <tr key={account.id} className="border-b hover:bg-slate-50">
                    <td className="p-4">{account.account_code}</td>
                    <td className="p-4 font-bold">{account.account_name}</td>
                    <td className="p-4">{accountLabels[account.account_type] ?? account.account_type}</td>
                    <td className="p-4">{accountLabels[account.account_subtype] ?? account.account_subtype}</td>
                    <td className="p-4">
                      {account.parent_id
                        ? names.get(account.parent_id) ?? "غير متاح"
                        : "—"}
                    </td>
                    <td className={`p-4 font-bold ${account.active ? "text-green-700" : "text-red-700"}`}>
                      {account.active ? "نشط" : "غير نشط"}
                    </td>
                    <td className="p-4">
                      {account.is_system ? "النظام" : "مخصص"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {accounts.length === 0 && (
              <p className="p-6 text-center text-slate-500">
                لا توجد حسابات مالية.
              </p>
            )}
          </div>
        </>
      )}
    </main>
  );
}