import HouseholdActionDialog, { HouseholdDialogPending } from "../HouseholdActionDialog";

import {
  createOpeningBalance,
  updateOpeningBalance,
  cancelOpeningBalance
} from "./actions";

import {
  getOpeningCancellationEligibility
} from "../../../../lib/household-opening-cancellation";
import {
  listHouseholdFinancialAccounts,
  type FinancialAccount
} from "../../../../lib/household-financial-accounts";
import {
  listHouseholdFinancialPeriods,
  type FinancialPeriod
} from "../../../../lib/household-financial-periods";
import Link from "next/link";
import {
  getHouseholdActivationStatus
} from "../../../../lib/household-financial-activation";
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

export default async function OpeningBalancesPage({
  searchParams
}: {
  searchParams: Promise<{ result?: string }>
}) {
  const params = await searchParams;

  let updateEnabled =
    process.env.HOUSEHOLD_FINANCIAL_OPERATIONS_ENABLED === "true" &&
    process.env.HOUSEHOLD_OPENING_BALANCE_UPDATE_ENABLED === "true";

  let creationEnabled =
    process.env.HOUSEHOLD_FINANCIAL_OPERATIONS_ENABLED === "true" &&
    process.env.HOUSEHOLD_OPENING_BALANCE_CREATION_ENABLED === "true";
  try {
    await requireHouseholdFinancialAccess();
  } catch {
    redirect("/dashboard");
  }

  const activation = await getHouseholdActivationStatus()
    .catch(() => null);

  const openingLocked =
    !activation ||
    activation.opening_balances_approved ||
    activation.previously_activated ||
    activation.financial_execution_enabled;

  updateEnabled = updateEnabled && !openingLocked;
  creationEnabled = creationEnabled && !openingLocked;

  let balances: OpeningBalance[] = [];
  let loaded = false;

  try {
    balances = await listHouseholdOpeningBalances();
    loaded = true;
  } catch {
    loaded = false;
  }

  let accounts: FinancialAccount[] = [];
  let periods: FinancialPeriod[] = [];
  let optionsLoaded = false;

  try {
    [accounts, periods] = await Promise.all([
      listHouseholdFinancialAccounts(),
      listHouseholdFinancialPeriods()
    ]);
    optionsLoaded = true;
  } catch {
    optionsLoaded = false;
  }

  const eligibleAccounts = accounts.filter(a =>
    a.active &&
    !a.is_system &&
    ["asset", "liability"].includes(a.account_type) &&
    !accounts.some(child => child.parent_id === a.id) &&
    !balances.some(b =>
      b.account_code === a.account_code &&
      (
        b.status === "draft" ||
        (b.status === "posted" && !b.is_reversed)
      )
    )
  );

  const openPeriods = periods.filter(p => p.status === "open");

  const cancellation = await getOpeningCancellationEligibility()
    .catch(() => null);

  const cancellationEnabled =
    cancellation?.enabled === true &&
    !openingLocked &&
    optionsLoaded &&
    loaded;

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
        {creationEnabled
          ? "إنشاء المسودات متاح وفق الصلاحيات."
          : "إنشاء الأرصدة الافتتاحية مغلق حاليا."}
      </div>

      <div className="mb-6 rounded-xl bg-blue-50 p-4 text-blue-900">
        {updateEnabled
          ? "تعديل مسودات الأرصدة الافتتاحية متاح."
          : "تعديل مسودات الأرصدة الافتتاحية مغلق حاليا."}
      </div>

      <div className="mb-6 rounded-xl border bg-white p-4">
        <p className="font-bold">
          {!activation
            ? "تعذر التحقق من حالة الاعتماد. الإنشاء والتعديل مغلقان."
            : openingLocked
              ? "الأرصدة الافتتاحية محمية من الإنشاء والتعديل."
              : "الأرصدة غير معتمدة. يمكن مراجعة المسودات وفق الصلاحيات."}
        </p>

        <Link
          href="/dashboard/financial/activation"
          className="mt-3 inline-block text-blue-700 underline"
        >
          اعتماد الأرصدة والتحكم بالتنفيذ المالي
        </Link>
      </div>

      <div className="mb-6 rounded-xl border bg-white p-4">
        {!cancellation
          ? "تعذر التحقق من أهلية الإلغاء."
          : cancellationEnabled
            ? "إلغاء المسودات الافتتاحية غير المعتمدة متاح."
            : "صلاحية إلغاء المسودات الافتتاحية مغلقة حاليا."}
      </div>

      {params.result === "cancelled" && (
        <p className="mb-6 rounded-xl bg-green-100 p-4 text-green-800">
          تم إلغاء المسودة مع حفظ سجلها التاريخي دون ترحيل مالي.
        </p>
      )}

      {params.result === "cancel_locked" && (
        <p className="mb-6 rounded-xl bg-red-100 p-4 text-red-800">
          صلاحية إلغاء المسودة مغلقة.
        </p>
      )}

      {params.result === "cancel_invalid" && (
        <p className="mb-6 rounded-xl bg-red-100 p-4 text-red-800">
          المسودة غير مؤهلة للإلغاء أو بيانات التأكيد غير مكتملة.
        </p>
      )}

      {params.result === "cancel_failed" && (
        <p className="mb-6 rounded-xl bg-red-100 p-4 text-red-800">
          تعذر تأكيد الإلغاء. راجع حالة المسودة قبل إعادة المحاولة.
        </p>
      )}

      {params.result === "updated" && (
        <p className="mb-6 rounded-xl bg-green-100 p-4 text-green-800">
          تم تعديل مسودة الرصيد الافتتاحي بنجاح دون ترحيلها.
        </p>
      )}

      {params.result === "update_invalid" && (
        <p className="mb-6 rounded-xl bg-red-100 p-4 text-red-800">
          يرجى التحقق من المبلغ والتاريخ والفترة المالية وسبب التعديل.
        </p>
      )}

      {params.result === "update_locked" && (
        <p className="mb-6 rounded-xl bg-red-100 p-4 text-red-800">
          صلاحية تعديل الأرصدة الافتتاحية مغلقة.
        </p>
      )}

      {params.result === "update_failed" && (
        <p className="mb-6 rounded-xl bg-red-100 p-4 text-red-800">
          تعذر تأكيد التعديل. تحقق من البيانات قبل إعادة المحاولة.
        </p>
      )}

      {params.result === "created" && (
        <p className="mb-6 rounded-xl bg-green-100 p-4 text-green-800">
          تم حفظ الرصيد الافتتاحي كمسودة دون ترحيله.
        </p>
      )}

      {params.result === "invalid" && (
        <p className="mb-6 rounded-xl bg-red-100 p-4 text-red-800">
          يرجى التحقق من الحساب والمبلغ والتاريخ والفترة المالية.
        </p>
      )}

      {params.result === "failed" && (
        <p className="mb-6 rounded-xl bg-red-100 p-4 text-red-800">
          تعذر تأكيد إنشاء الرصيد. تحقق من القائمة قبل إعادة المحاولة.
        </p>
      )}

      {loaded && (
        <section className="mb-6 rounded-xl bg-white p-6 shadow">
          <h2 className="mb-4 text-xl font-bold">
            إنشاء رصيد افتتاحي
          </h2>

          {!optionsLoaded && (
            <p className="mb-4 text-red-700">
              تعذر تحميل الحسابات أو الفترات المالية.
            </p>
          )}

          <HouseholdActionDialog title="إنشاء رصيد افتتاحي" size="wide" disabled={!creationEnabled || !optionsLoaded || eligibleAccounts.length === 0 || openPeriods.length === 0}>
            <form action={createOpeningBalance}>
            <fieldset
              disabled={
                !creationEnabled ||
                !optionsLoaded ||
                eligibleAccounts.length === 0 ||
                openPeriods.length === 0
              }
              className="grid gap-4 disabled:opacity-50 md:grid-cols-2"
            >
              <label className="grid gap-2">
                الحساب المالي
                <select
                  name="account_id"
                  required
                  defaultValue=""
                  className="rounded-lg border p-3"
                >
                  <option value="" disabled>
                    اختر الحساب المالي
                  </option>

                  {eligibleAccounts.map(a => (
                    <option key={a.id} value={a.id}>
                      {a.account_code} - {a.account_name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="grid gap-2">
                المبلغ بالدينار البحريني
                <input
                  name="amount"
                  inputMode="decimal"
                  pattern="[0-9]{1,15}(\.[0-9]{1,3})?"
                  placeholder="0.000"
                  required
                  className="rounded-lg border p-3"
                />
              </label>

              <label className="grid gap-2">
                تاريخ الرصيد الافتتاحي
                <input
                  name="transaction_date"
                  type="date"
                  required
                  className="rounded-lg border p-3"
                />
              </label>

              <label className="grid gap-2">
                البيان
                <input
                  name="description"
                  defaultValue="رصيد افتتاحي"
                  maxLength={1000}
                  className="rounded-lg border p-3"
                />
              </label>

              <div className="rounded-lg bg-slate-50 p-4 md:col-span-2">
                <p className="font-bold">الفترات المالية المفتوحة</p>

                {openPeriods.map(p => (
                  <p key={p.id} className="mt-2 text-sm">
                    {p.period_name}: {p.start_date} - {p.end_date}
                  </p>
                ))}

                {openPeriods.length === 0 && (
                  <p>لا توجد فترة مالية مفتوحة.</p>
                )}

                <p className="mt-3 text-sm text-slate-600">
                  ينشأ القيد المحاسبي المتوازن تلقائيا بحالة مسودة.
                  لا يترتب على الحفظ ترحيل مالي.
                </p>
              </div>

              <button
                type="submit"
                className="rounded-lg bg-blue-700 px-5 py-3 font-bold text-white" data-management-button-tone="success"
              >
                حفظ الرصيد الافتتاحي كمسودة
              </button>
            </fieldset>
            <HouseholdDialogPending />
          </form>
          </HouseholdActionDialog>
        </section>
      )}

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
                    "الحالة", "الإجراءات",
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
                    <td className="p-4">
                      {balance.status === "draft" && !balance.is_reversed ? (
                        updateEnabled ? (
                          <HouseholdActionDialog title={"تعديل رصيد: " + balance.account_name} triggerLabel="تعديل" description={balance.transaction_date + " — " + balance.amount + " د.ب"}>
                            <form
                              action={updateOpeningBalance}
                              className="mt-3 grid gap-3 rounded-lg border bg-slate-50 p-4"
                            >
                              <input
                                type="hidden"
                                name="transaction_id"
                                value={balance.id}
                              />

                              <label className="grid gap-1">
                                المبلغ الجديد
                                <input
                                  name="amount"
                                  inputMode="decimal"
                                  defaultValue={balance.amount}
                                  pattern="[0-9]{1,15}(\.[0-9]{1,3})?"
                                  required
                                  className="rounded-lg border bg-white p-2"
                                />
                              </label>

                              <label className="grid gap-1">
                                التاريخ
                                <input
                                  type="date"
                                  name="transaction_date"
                                  defaultValue={balance.transaction_date}
                                  required
                                  className="rounded-lg border bg-white p-2"
                                />
                              </label>

                              <label className="grid gap-1">
                                سبب التعديل
                                <textarea
                                  name="reason"
                                  minLength={3}
                                  maxLength={500}
                                  required
                                  className="rounded-lg border bg-white p-2"
                                />
                              </label>

                              <p className="text-xs text-slate-600">
                                سيبقى الرصيد مسودة دون ترحيل مالي.
                              </p>

                              <button
                                type="submit"
                                className="rounded-lg bg-green-700 p-2 font-bold text-white" data-management-button-tone="success"
                              >
                                حفظ التعديلات
                              </button>
                              <HouseholdDialogPending />
                            </form>
                          </HouseholdActionDialog>
                        ) : (
                          <button
                            disabled
                            className="rounded-lg bg-slate-200 px-4 py-2 text-slate-500"
                          >
                            تعديل
                          </button>
                        )
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}

                      {balance.status === "draft" &&
                       !balance.is_reversed && (
                        <div className="mt-3">
                          {cancellation?.linkedTransactionIds.has(balance.id) ? (
                            <p className="text-xs text-amber-700">
                              مرتبطة بالتزام مالي
                            </p>
                          ) : cancellationEnabled &&
                              openPeriods.some(period =>
                                period.start_date <= balance.transaction_date &&
                                period.end_date >= balance.transaction_date
                              ) ? (
                            <HouseholdActionDialog title={"إلغاء رصيد: " + balance.account_name} triggerLabel="إلغاء المسودة" danger description={balance.transaction_date + " — " + balance.amount + " د.ب"}>
                              <form
                                action={cancelOpeningBalance}
                                className="mt-3 grid gap-3 rounded-lg border border-red-200 bg-red-50 p-4"
                              >
                                <input
                                  type="hidden"
                                  name="transaction_id"
                                  value={balance.id}
                                />

                                <label className="grid gap-1">
                                  سبب الإلغاء
                                  <textarea
                                    name="reason"
                                    required
                                    minLength={3}
                                    maxLength={500}
                                    className="rounded-lg border bg-white p-2"
                                  />
                                </label>

                                <p className="text-xs text-red-800">
                                  ستلغى المسودة مع حفظ سجلها التاريخي،
                                  ويمكن إنشاء مسودة بديلة دون ترحيل مالي.
                                </p>

                                <label className="flex items-start gap-2">
                                  <input
                                    type="checkbox"
                                    name="confirmed"
                                    value="yes"
                                    required
                                  />
                                  أؤكد إلغاء هذه المسودة
                                </label>

                                <button
                                  type="submit"
                                  className="rounded-lg bg-red-700 p-2 font-bold text-white" data-management-button-tone="neutral"
                                >
                                  تأكيد الإلغاء
                                </button>
                                <HouseholdDialogPending />
                              </form>
                            </HouseholdActionDialog>
                          ) : (
                            <button
                              disabled
                              className="rounded-lg bg-slate-200 px-4 py-2 text-slate-500" data-management-button-tone="neutral"
                            >
                              إلغاء المسودة
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}

                {balances.length === 0 && (
                  <tr>
                    <td colSpan={11} className="p-10 text-center text-slate-500">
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