import HouseholdActionDialog, { HouseholdDialogPending } from "../HouseholdActionDialog";

import {
  FinancialFilterPanel,
  filterMovements,
  sumFinancialAmounts,
  type FinancialFilters
} from "../financial-movement-filters";

import Link from "next/link";
import { redirect } from "next/navigation";

import {
  requireHouseholdFinancialAccess
} from "../../../../lib/household-financial-access";

import {
  listHouseholdFinancialAccounts,
  type FinancialAccount
} from "../../../../lib/household-financial-accounts";

import {
  listHouseholdFinancialPeriods,
  type FinancialPeriod
} from "../../../../lib/household-financial-periods";

import {
  listHouseholdFinancialTransfers,
  type FinancialTransfer
} from "../../../../lib/household-financial-transfers";

import {
  createTransferDraft,
  updateTransferDraft
} from "./actions";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const methods: Record<string, string> = {
  cash: "نقدي - إيداع أو سحب",
  benefitpay: "BenefitPay",
  bank_transfer: "تحويل بنكي",
  cheque: "شيك",
  other: "أخرى"
};

const statuses: Record<string, string> = {
  draft: "مسودة",
  posted: "مرحلة",
  cancelled: "ملغاة"
};

const messages: Record<string, string> = {
  created: "تم إنشاء مسودة التحويل بنجاح.",
  updated: "تم تعديل مسودة التحويل بنجاح.",
  invalid: "يرجى التحقق من بيانات التحويل.",
  failed: "تعذر حفظ التحويل. تحقق من البيانات والفترة المالية.",
  locked: "عملية التحويل المطلوبة غير مفعلة."
};

const fieldClass =
  "mt-2 w-full rounded-lg border border-slate-300 bg-white p-3";

function TransferForm({
  accounts,
  enabled,
  today,
  draft
}: {
  accounts: FinancialAccount[];
  enabled: boolean;
  today: string;
  draft?: FinancialTransfer;
}) {
  const editing = Boolean(draft);

  return (
    <HouseholdActionDialog title={editing ? "تعديل مسودة التحويل" : "تسجيل تحويل جديد"} description={draft ? draft.source_account_name + " ← " + draft.destination_account_name + " — " + draft.amount + " د.ب" : undefined} size="wide" disabled={!enabled}>
      <form
      action={editing ? updateTransferDraft : createTransferDraft}
      className="mt-4"
    >
      {draft && (
        <input
          type="hidden"
          name="transaction_id"
          value={draft.id}
        />
      )}

      <fieldset
        disabled={!enabled}
        className="grid gap-4 disabled:opacity-60 md:grid-cols-2"
      >
        <label>
          الحساب المصدر
          <select
            name="source_account_id"
            required
            defaultValue={draft?.source_account_id ?? ""}
            className={fieldClass}
          >
            <option value="">اختر الحساب المصدر</option>
            {accounts.map(account => (
              <option key={account.id} value={account.id}>
                {account.account_code} - {account.account_name}
              </option>
            ))}
          </select>
        </label>

        <label>
          الحساب المستفيد
          <select
            name="destination_account_id"
            required
            defaultValue={draft?.destination_account_id ?? ""}
            className={fieldClass}
          >
            <option value="">اختر الحساب المستفيد</option>
            {accounts.map(account => (
              <option key={account.id} value={account.id}>
                {account.account_code} - {account.account_name}
              </option>
            ))}
          </select>
        </label>

        <label>
          مبلغ التحويل (د.ب)
          <input
            name="amount"
            type="text"
            inputMode="decimal"
            pattern="[0-9]{1,15}(\.[0-9]{1,3})?"
            defaultValue={draft?.amount ?? ""}
            required
            className={fieldClass}
          />
        </label>

        <label>
          تاريخ التحويل
          <input
            name="transaction_date"
            type="date"
            max={today}
            defaultValue={draft?.transaction_date ?? today}
            required
            className={fieldClass}
          />
        </label>

        <label>
          طريقة التحويل
          <select
            name="payment_method"
            required
            defaultValue={draft?.payment_method ?? "bank_transfer"}
            className={fieldClass}
          >
            {Object.entries(methods).map(([key, value]) => (
              <option key={key} value={key}>{value}</option>
            ))}
          </select>
        </label>

        <label>
          الرقم المرجعي (اختياري)
          <input
            name="reference_no"
            maxLength={200}
            defaultValue={draft?.reference_no ?? ""}
            className={fieldClass}
          />
        </label>

        <label className="md:col-span-2">
          وصف التحويل
          <textarea
            name="description"
            required
            maxLength={1000}
            defaultValue={draft?.description ?? ""}
            className={fieldClass}
          />
        </label>

        {editing && (
          <label className="md:col-span-2">
            سبب التعديل
            <textarea
              name="reason"
              required
              minLength={3}
              maxLength={500}
              className={fieldClass}
            />
          </label>
        )}

        <div className="md:col-span-2">
          <button
            type="submit"
            className="rounded-lg bg-blue-700 px-6 py-3 text-white disabled:bg-slate-400"
          >
            {editing ? "حفظ التعديل" : "تسجيل مسودة التحويل"}
          </button>
        </div>
      </fieldset>
      <HouseholdDialogPending />
    </form>
    </HouseholdActionDialog>
  );
}

export default async function TransfersPage({
  searchParams
}: {
  searchParams: Promise<FinancialFilters & { result?: string }>;
}) {
  try {
    await requireHouseholdFinancialAccess();
  } catch {
    redirect("/dashboard");
  }

  const params = await searchParams;
  const { result } = params;

  let transfers: FinancialTransfer[] = [];
  let accounts: FinancialAccount[] = [];
  let periods: FinancialPeriod[] = [];
  let loaded = false;

  try {
    [transfers, accounts, periods] = await Promise.all([
      listHouseholdFinancialTransfers(),
      listHouseholdFinancialAccounts(),
      listHouseholdFinancialPeriods()
    ]);
    loaded = true;
  } catch {
    loaded = false;
  }

  const eligibleAccounts = accounts
    .filter(account =>
      account.active &&
      !account.is_system &&
      account.account_type === "asset" &&
      ["cash", "bank"].includes(account.account_subtype) &&
      !accounts.some(child => child.parent_id === account.id)
    )
    .sort((a, b) =>
      Number(b.account_subtype === "bank") -
      Number(a.account_subtype === "bank") ||
      a.account_code.localeCompare(b.account_code)
    );

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bahrain",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());

  const openPeriods = periods.filter(
    period =>
      period.status === "open" &&
      period.start_date <= today
  );

  const globalEnabled =
    process.env.HOUSEHOLD_FINANCIAL_OPERATIONS_ENABLED === "true";

  const ready =
    loaded &&
    eligibleAccounts.length >= 2 &&
    openPeriods.length > 0;

  const creationEnabled =
    ready &&
    globalEnabled &&
    process.env.HOUSEHOLD_TRANSFER_CREATION_ENABLED === "true";

  const updateEnabled =
    ready &&
    globalEnabled &&
    process.env.HOUSEHOLD_TRANSFER_UPDATE_ENABLED === "true";

  const drafts = transfers.filter(
    transfer =>
      transfer.status === "draft" &&
      transfer.is_balanced === true &&
      !transfer.is_reversed
  );

  const invalidCount = transfers.filter(
    transfer => transfer.is_balanced !== true
  ).length;

  const filters = filterMovements(
    transfers,
    params,
    transfer => [
      transfer.source_account_name,
      transfer.destination_account_name,
      transfer.period_name,
      methods[transfer.payment_method ?? ""]
    ].join(" ")
  );

  const filteredTransfers = filters.filtered;

  const filteredTotal = sumFinancialAmounts(
    filteredTransfers.map(t => t.amount)
  );

  const postedTotal = sumFinancialAmounts(
    filteredTransfers.filter(t =>
      t.status === "posted" && !t.is_reversed
    ).map(t => t.amount)
  );

  const summary = [
    ["إجمالي التحويلات", transfers.length],
    ["المسودات", transfers.filter(t => t.status === "draft").length],
    ["المرحلة", transfers.filter(t => t.status === "posted").length],
    ["الملغاة", transfers.filter(t => t.status === "cancelled").length],
    ["غير المتوازنة", invalidCount]
  ] as const;

  return (
    <main
      dir="rtl"
      className="min-h-screen bg-slate-100 p-8 text-slate-900"
    >
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">
            التحويلات المالية
          </h1>
          <p className="mt-2 text-slate-600">
            التحويل بين الحسابات البنكية والصندوق النقدي
          </p>
        </div>

        <Link
          href="/dashboard/financial"
          className="rounded-lg bg-slate-700 px-5 py-3 text-white"
        >
          العودة إلى الإدارة المالية
        </Link>
      </header>

      <div className="mb-6 rounded-xl bg-amber-100 p-4 text-amber-900">
        التحويلات ليست إيرادات أو مصروفات.
        تسجل الرسوم البنكية كمصروف مستقل.
        الترحيل والإلغاء والعكس المالي غير متاحة في هذه الصفحة.
      </div>

      {result && messages[result] && (
        <p className={`mb-6 rounded-xl p-4 ${
          ["created", "updated"].includes(result)
            ? "bg-green-100 text-green-800"
            : "bg-red-100 text-red-800"
        }`}>
          {messages[result]}
        </p>
      )}

      {!loaded ? (
        <p className="rounded-xl bg-red-100 p-5 text-red-800">
          تعذر تحميل بيانات التحويلات المالية.
        </p>
      ) : (
        <>
          <div className="mb-6 grid gap-4 md:grid-cols-5">
            {summary.map(([label, value]) => (
              <section
                key={label}
                className="rounded-xl bg-white p-5 shadow"
              >
                <p className="text-slate-500">{label}</p>
                <p className="mt-2 text-2xl font-bold">{value}</p>
              </section>
            ))}
          </div>

          {invalidCount > 0 && (
            <p className="mb-6 rounded-xl bg-red-100 p-4 text-red-800">
              توجد تحويلات غير متوازنة أو ناقصة البيانات.
            </p>
          )}

          <section className="mb-6 rounded-xl bg-white p-6 shadow">
            <h2 className="text-xl font-bold">
              تسجيل تحويل مالي
            </h2>

            <p className="mt-2 text-slate-600">
              {creationEnabled
                ? "التسجيل متاح كمسودة فقط."
                : "تسجيل التحويلات غير متاح حالياً."}
            </p>

            <p className="mt-2 text-sm text-slate-600">
              الفترات المفتوحة: {openPeriods.length
                ? openPeriods.map(p =>
                    `${p.period_name} (${p.start_date} - ${p.end_date})`
                  ).join(" | ")
                : "لا توجد"}
            </p>

            <TransferForm
              accounts={eligibleAccounts}
              enabled={creationEnabled}
              today={today}
            />
          </section>

          <section className="mb-6 rounded-xl bg-white p-6 shadow">
            <h2 className="mb-4 text-xl font-bold">
              تعديل مسودات التحويلات
            </h2>

            <p className="mb-4 text-slate-600">
              {updateEnabled
                ? "تعديل المسودات متاح."
                : "تعديل المسودات غير متاح حالياً."}
            </p>

            {drafts.length === 0 ? (
              <p className="text-slate-500">
                لا توجد مسودات متاحة للتعديل.
              </p>
            ) : drafts.map(draft => (
              <div
                key={draft.id}
                className="mb-3 rounded-lg border p-4"
              >
                <p className="font-bold text-blue-800">
                  {draft.source_account_name}
                  {" ← إلى "}
                  {draft.destination_account_name}
                  {" - "}
                  {draft.amount} د.ب
                </p>

                <TransferForm
                  accounts={eligibleAccounts}
                  enabled={updateEnabled}
                  today={today}
                  draft={draft}
                />
              </div>
            ))}
          </section>

          <section className="rounded-xl bg-white p-6 shadow">
            <h2 className="mb-4 text-xl font-bold">
              سجل التحويلات المالية
            </h2>

            <FinancialFilterPanel
              path="/dashboard/financial/transfers"
              filters={filters}
              count={filteredTransfers.length}
              totalCount={transfers.length}
              totals={[
                {
                  label: "إجمالي التحويلات المطابقة",
                  value: filteredTotal === "غير متاح"
                    ? filteredTotal : filteredTotal + " د.ب"
                },
                {
                  label: "المرحلة غير المعكوسة",
                  value: postedTotal === "غير متاح"
                    ? postedTotal : postedTotal + " د.ب"
                }
              ]}
            />

            {filteredTransfers.length === 0 ? (
              <p className="text-slate-500">
                {transfers.length === 0
      ? "لا توجد تحويلات مالية مسجلة."
      : "لا توجد تحويلات مطابقة لمعايير البحث."}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full whitespace-nowrap text-right text-sm">
                  <thead className="bg-slate-100">
                    <tr>
                      {[
                        "رقم الحركة",
                        "التاريخ",
                        "الفترة",
                        "المصدر",
                        "المستفيد",
                        "المبلغ (د.ب)",
                        "الطريقة",
                        "الوصف",
                        "المرجع",
                        "الحالة",
                        "التوازن"
                      ].map(label => (
                        <th key={label} className="p-3">
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>

                  <tbody>
                    {filteredTransfers.map(transfer => (
                      <tr key={transfer.id} className="border-b">
                        <td className="p-3">{transfer.transaction_no}</td>
                        <td className="p-3">{transfer.transaction_date}</td>
                        <td className="p-3">{transfer.period_name}</td>
                        <td className="p-3">{transfer.source_account_name ?? "غير محدد"}</td>
                        <td className="p-3">{transfer.destination_account_name ?? "غير محدد"}</td>
                        <td className="p-3 font-bold">{transfer.amount ?? "غير متاح"}</td>
                        <td className="p-3">
                          {methods[transfer.payment_method ?? ""] ??
                            transfer.payment_method ?? "-"}
                        </td>
                        <td className="p-3">{transfer.description}</td>
                        <td className="p-3">{transfer.reference_no ?? "-"}</td>
                        <td className="p-3">
                          {transfer.is_reversed
                            ? "معكوسة"
                            : statuses[transfer.status] ?? transfer.status}
                        </td>
                        <td className={`p-3 font-bold ${
                          transfer.is_balanced
                            ? "text-green-700"
                            : "text-red-700"
                        }`}>
                          {transfer.is_balanced
                            ? "متوازن"
                            : "غير متوازن"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}
