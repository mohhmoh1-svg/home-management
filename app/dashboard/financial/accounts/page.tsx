import HouseholdActionDialog, { HouseholdDialogPending } from "../HouseholdActionDialog";

import { createFinancialAccount, initializeFinancialCategories } from "./actions";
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

export default async function FinancialAccountsPage({
  searchParams
}: {
  searchParams: Promise<{ result?: string; q?: string; type?: string; status?: string; source?: string }>
}) {
  const params = await searchParams;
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

  const creationEnabled =
    process.env.HOUSEHOLD_FINANCIAL_OPERATIONS_ENABLED === "true" &&
    process.env.HOUSEHOLD_ACCOUNT_CREATION_ENABLED === "true";

  const eligibleParents = accounts.filter(a =>
    a.active &&
    ["1100", "1200", "1300", "1400",
     "2100", "2200", "4000", "5000"].includes(a.account_code)
  );

  const query = typeof params.q === "string"
    ? params.q.trim().slice(0, 200)
    : "";

  const normalize = (value: string) =>
    value.normalize("NFKC")
      .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
      .replace(/[أإآ]/g, "ا")
      .replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 1632))
      .replace(/[۰-۹]/g, c => String(c.charCodeAt(0) - 1776))
      .toLowerCase();

  const type = ["asset", "liability", "equity", "income", "expense"]
    .includes(params.type ?? "") ? params.type : "";

  const status = ["active", "inactive"]
    .includes(params.status ?? "") ? params.status : "";

  const source = ["system", "custom"]
    .includes(params.source ?? "") ? params.source : "";

  const filteredAccounts = accounts.filter(account => {
    const matchesQuery =
      !query ||
      normalize(account.account_name).includes(normalize(query)) ||
      normalize(account.account_code).includes(normalize(query));

    return matchesQuery &&
      (!type || account.account_type === type) &&
      (!status || account.active === (status === "active")) &&
      (!source || account.is_system === (source === "system"));
  });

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
        {creationEnabled
          ? "إنشاء الحسابات متاح. التعديل والحذف غير متاحين."
          : "إنشاء الحسابات مغلق حاليًا."}
      </div>

      {params.result === "initialized" && (
        <p className="mb-6 rounded-xl bg-green-100 p-4 text-green-800">
          تم تجهيز الحسابات والتصنيفات المالية الـ23 بنجاح.
        </p>
      )}

      {params.result === "initialization_failed" && (
        <p className="mb-6 rounded-xl bg-red-100 p-4 text-red-800">
          لم يكتمل التجهيز. تحقق من الحسابات والتصنيفات قبل إعادة المحاولة.
        </p>
      )}

      {params.result === "initialization_locked" && (
        <p className="mb-6 rounded-xl bg-red-100 p-4 text-red-800">
          الإنشاء الجماعي مغلق أو لم يتم تأكيد الطلب.
        </p>
      )}

      {loaded &&
       creationEnabled &&
       process.env.HOUSEHOLD_CATEGORY_CREATION_ENABLED === "true" &&
       process.env.HOUSEHOLD_CATEGORY_INITIALIZATION_ENABLED === "true" && (
        <section className="mb-6 rounded-xl border border-blue-200 bg-white p-6 shadow">
          <h2 className="mb-4 text-xl font-bold">
            تأسيس حسابات الإيرادات والمصروفات
          </h2>

          <p className="mb-4 text-slate-600">
            إنشاء 6 حسابات إيرادات و17 حساب مصروفات
            والتصنيفات المرتبطة بها دون تسجيل حركات مالية.
          </p>

          <HouseholdActionDialog title="تأسيس حسابات الإيرادات والمصروفات" triggerLabel="إنشاء الحسابات والتصنيفات">
            <form action={initializeFinancialCategories}>
            <label className="mb-4 flex items-center gap-3">
              <input
                type="checkbox"
                name="confirm"
                value="yes"
                required
              />
              أؤكد إنشاء الحسابات والتصنيفات المعتمدة.
            </label>

            <button
              type="submit"
              className="rounded-lg bg-blue-700 px-5 py-3 font-bold text-white" data-management-button-tone="success"
            >
              إنشاء الحسابات والتصنيفات الـ23
            </button>
            <HouseholdDialogPending />
          </form>
          </HouseholdActionDialog>
        </section>
      )}

      {params.result === "created" && (
        <p className="mb-6 rounded-xl bg-green-100 p-4 text-green-800">
          تم إنشاء الحساب المالي بنجاح.
        </p>
      )}

      {params.result === "invalid" && (
        <p className="mb-6 rounded-xl bg-red-100 p-4 text-red-800">
          يرجى التحقق من بيانات الحساب.
        </p>
      )}

      {params.result === "failed" && (
        <p className="mb-6 rounded-xl bg-red-100 p-4 text-red-800">
          تعذر تأكيد إنشاء الحساب. تحقق من القائمة قبل إعادة المحاولة.
        </p>
      )}

      {loaded && (
        <section className="mb-6 rounded-xl bg-white p-6 shadow">
          <h2 className="mb-4 text-xl font-bold">
            إنشاء حساب مالي
          </h2>

          <HouseholdActionDialog title="إنشاء حساب مالي" disabled={!creationEnabled || eligibleParents.length === 0} size="wide">
            <form action={createFinancialAccount}>
            <fieldset
              disabled={!creationEnabled || eligibleParents.length === 0}
              className="grid gap-4 disabled:opacity-50 md:grid-cols-3"
            >
              <label className="grid gap-2">
                الحساب الرئيسي
                <select
                  name="parent_id"
                  required
                  defaultValue=""
                  className="rounded-lg border p-3"
                >
                  <option value="" disabled>
                    اختر الحساب الرئيسي
                  </option>
                  {eligibleParents.map(a => (
                    <option key={a.id} value={a.id}>
                      {a.account_code} - {a.account_name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="grid gap-2">
                رمز الحساب
                <input
                  name="account_code"
                  required
                  inputMode="numeric"
                  pattern="[0-9]{5,12}"
                  maxLength={12}
                  className="rounded-lg border p-3"
                />
              </label>

              <label className="grid gap-2">
                اسم الحساب
                <input
                  name="account_name"
                  required
                  maxLength={200}
                  className="rounded-lg border p-3"
                />
              </label>

              <p className="text-sm text-slate-600 md:col-span-3">
                يجب أن يبدأ رمز الحساب برمز الحساب الرئيسي.
                يتم تحديد الطبيعة المحاسبية تلقائيًا.
              </p>

              <button
                type="submit"
                className="rounded-lg bg-blue-700 px-5 py-3 font-bold text-white" data-management-button-tone="success"
              >
                إنشاء الحساب المالي
              </button>
            </fieldset>
            <HouseholdDialogPending />
          </form>
          </HouseholdActionDialog>
        </section>
      )}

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

          <section className="mb-6 rounded-xl bg-white p-6 shadow">
            <h2 className="mb-4 text-xl font-bold">
              البحث وتصفية الحسابات
            </h2>

            <form method="get" className="grid gap-4 md:grid-cols-4">
              <label className="grid gap-2">
                البحث
                <input
                  name="q"
                  defaultValue={query}
                  maxLength={200}
                  placeholder="اسم الحساب أو رمزه"
                  className="rounded-lg border p-3"
                />
              </label>

              <label className="grid gap-2">
                نوع الحساب
                <select name="type" defaultValue={type ?? ""}
                  className="rounded-lg border p-3">
                  <option value="">جميع الأنواع</option>
                  {["asset", "liability", "equity", "income", "expense"]
                    .map(value => (
                      <option key={value} value={value}>
                        {accountLabels[value]}
                      </option>
                    ))}
                </select>
              </label>

              <label className="grid gap-2">
                الحالة
                <select name="status" defaultValue={status ?? ""}
                  className="rounded-lg border p-3">
                  <option value="">جميع الحالات</option>
                  <option value="active">نشط</option>
                  <option value="inactive">غير نشط</option>
                </select>
              </label>

              <label className="grid gap-2">
                مصدر الحساب
                <select name="source" defaultValue={source ?? ""}
                  className="rounded-lg border p-3">
                  <option value="">جميع الحسابات</option>
                  <option value="system">حسابات النظام</option>
                  <option value="custom">الحسابات المخصصة</option>
                </select>
              </label>

              <div className="flex flex-wrap gap-3 md:col-span-4">
                <button type="submit"
                  className="rounded-lg bg-blue-700 px-6 py-3 font-bold text-white">
                  بحث وتصفية
                </button>

                <Link href="/dashboard/financial/accounts"
                  className="rounded-lg bg-slate-200 px-6 py-3">
                  إعادة ضبط
                </Link>
              </div>
            </form>

            <p className="mt-4 border-t pt-4 font-bold text-slate-700">
              نتائج البحث: {filteredAccounts.length} من {accounts.length} حسابًا
            </p>
          </section>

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
                {filteredAccounts.map(account => (
                  <tr key={account.id} className="border-b hover:bg-slate-50">
                    <td className="p-4">{account.account_code}</td>
                    <td className="p-4 font-bold">
                      {account.account_name}

                      {(!account.is_system ||
                        account.account_code === "3100") &&
                        !accounts.some(child =>
                          child.parent_id === account.id
                        ) && (
                        <Link
                          href={
                            "/dashboard/financial/account-statement?account=" +
                            account.id
                          }
                          className="mt-2 block text-sm font-medium text-blue-700"
                        >
                          عرض كشف الحساب
                        </Link>
                      )}
                    </td>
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

            {filteredAccounts.length === 0 && (
              <p className="p-6 text-center text-slate-500">
                لا توجد حسابات مطابقة لمعايير البحث.
              </p>
            )}
          </div>
        </>
      )}
    </main>
  );
}
