import HouseholdActionDialog, { HouseholdDialogPending } from "./HouseholdActionDialog";

import { getHouseholdPool } from "../../../lib/household-db";
import {
  requireHouseholdFinancialAccess
} from "../../../lib/household-financial-access";
import {
  listHouseholdFinancialAccounts
} from "../../../lib/household-financial-accounts";
import {
  listHouseholdFinancialPeriods
} from "../../../lib/household-financial-periods";
import {
  type IncomeExpenseType, type IncomeExpenseEntry, type IncomeExpenseDraftDetails
} from "../../../lib/household-financial-income-expense";
import {
  createIncomeExpenseDraft, updateIncomeExpenseDraft
} from "./income-expense-actions";

type Category = {
  id: string;
  category_code: string;
  category_name: string;
  category_type: string;
  account_id: string;
  active: boolean;
};

export default async function IncomeExpenseForm({
  type,
  result,
  draft
}: {
  type: IncomeExpenseType;
  result?: string;
  draft?: IncomeExpenseEntry & IncomeExpenseDraftDetails;
}) {
  await requireHouseholdFinancialAccess();

  const editing = Boolean(draft);

  const enabled =
    process.env.HOUSEHOLD_FINANCIAL_OPERATIONS_ENABLED === "true" &&
    (editing
      ? process.env.HOUSEHOLD_INCOME_EXPENSE_UPDATE_ENABLED === "true"
      : process.env.HOUSEHOLD_INCOME_EXPENSE_CREATION_ENABLED === "true");

  const isIncome = type === "income";

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bahrain",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());

  const options = await Promise.all([
    listHouseholdFinancialAccounts(),
    listHouseholdFinancialPeriods(),
    getHouseholdPool().query<Category>(
      "SELECT * FROM household.list_financial_categories()"
    )
  ]).catch(() => null);

  if (!options) {
    return (
      <p className="mb-6 rounded-xl bg-red-100 p-4 text-red-800">
        تعذر تحميل خيارات التسجيل المالي.
      </p>
    );
  }

  const [accounts, periods, categoryResult] = options;

  const leafAccounts = accounts.filter(a =>
    a.active &&
    !a.is_system &&
    !accounts.some(child => child.parent_id === a.id)
  );

  const categories = categoryResult.rows.filter(c =>
    c.active &&
    c.category_type === type &&
    leafAccounts.some(a =>
      a.id === c.account_id &&
      a.account_type === type
    )
  ).sort((a, b) =>
    a.category_code.localeCompare(b.category_code)
  );

  const paymentAccounts = leafAccounts.filter(a =>
    a.account_type === "asset" &&
    ["bank", "cash"].includes(a.account_subtype)
  ).sort((a, b) =>
    Number(b.account_subtype === "bank") -
    Number(a.account_subtype === "bank") ||
    a.account_code.localeCompare(b.account_code)
  );

  const openPeriods = periods.filter(p =>
    p.status === "open" &&
    p.start_date <= today
  );

  const ready =
    enabled &&
    categories.length > 0 &&
    paymentAccounts.length > 0 &&
    openPeriods.length > 0;

  const fieldClass = "rounded-lg border bg-white p-3";

  const messages: Record<string, string> = {
    created: "تم تسجيل الحركة كمسودة مالية.",
    invalid: "يرجى التحقق من بيانات الحركة.",
    failed: "تعذر تأكيد التسجيل. تحقق من القائمة قبل إعادة المحاولة.",
    locked: "التسجيل المالي مغلق حاليًا.",
    updated: "تم تعديل المسودة المالية بنجاح.",
    update_invalid: "بيانات التعديل أو سبب التعديل غير صالحة.",
    update_failed: "تعذر تأكيد التعديل. تحقق من البيانات الحالية.",
    update_locked: "تعديل المسودات مغلق حاليًا."
  };

  return (
    <section className="mb-6 rounded-xl bg-white p-6 shadow">
      <h2 className="mb-4 text-xl font-bold">
        {editing ? "تعديل المسودة" : isIncome ? "تسجيل إيراد جديد" : "تسجيل مصروف جديد"}
      </h2>

      {result && messages[result] && (
        <p className={`mb-4 rounded-lg p-4 ${
          (result === "created" || result === "updated")
            ? "bg-green-100 text-green-800"
            : "bg-red-100 text-red-800"
        }`}>
          {messages[result]}
        </p>
      )}

      <p className="mb-4 rounded-lg bg-amber-50 p-3 text-amber-900">
        {enabled
          ? editing ? "يتم تعديل المسودة دون ترحيل." : "يتم حفظ الحركة كمسودة متوازنة دون ترحيل."
          : editing ? "التعديل مغلق حاليًا." : "التسجيل مغلق حاليًا حتى اكتمال الاختبارات."}
      </p>

      <HouseholdActionDialog title={draft ? "تعديل المسودة " + draft.transaction_no : isIncome ? "تسجيل إيراد جديد" : "تسجيل مصروف جديد"} triggerLabel={editing ? "تعديل المسودة" : undefined} description={draft ? draft.amount + " د.ب" : undefined} size="wide" disabled={!ready}>
        <form action={editing ? updateIncomeExpenseDraft : createIncomeExpenseDraft}>
        {draft && (
          <input type="hidden" name="transaction_id" value={draft.transaction_id} />
        )}
        <input
          type="hidden"
          name="transaction_type"
          value={type}
        />

        <fieldset
          disabled={!ready}
          className="grid gap-4 disabled:opacity-50 md:grid-cols-3"
        >
          <label className="grid gap-2">
            التصنيف المالي
            <select
              name="category_id"
              required
              defaultValue={draft?.category_id ?? ""}
              className={fieldClass}
            >
              <option value="" disabled>اختر التصنيف</option>
              {categories.map(c => (
                <option key={c.id} value={c.id}>
                  {c.category_code} - {c.category_name}
                </option>
              ))}
            </select>
          </label>

          <label className="grid gap-2">
            {isIncome ? "حساب الاستلام" : "حساب الدفع"}
            <select
              name="payment_account_id"
              required
              defaultValue={draft?.payment_account_id ?? ""}
              className={fieldClass}
            >
              <option value="" disabled>اختر الحساب</option>
              {paymentAccounts.map(a => (
                <option key={a.id} value={a.id}>
                  {a.account_code} - {a.account_name}
                </option>
              ))}
            </select>
          </label>

          <label className="grid gap-2">
            {isIncome ? "طريقة الاستلام" : "طريقة الدفع"}
            <select
              name="payment_method"
              required
              defaultValue={draft?.payment_method ?? ""}
              className={fieldClass}
            >
              <option value="" disabled>اختر الطريقة</option>
              <option value="benefitpay">BenefitPay</option>
              <option value="bank_transfer">تحويل بنكي</option>
              <option value="bank_card">بطاقة بنكية</option>
              <option value="cash">نقدي</option>
              <option value="cheque">شيك</option>
              <option value="other">أخرى</option>
            </select>
          </label>

          <label className="grid gap-2">
            المبلغ (د.ب)
            <input
              name="amount"
              defaultValue={draft?.amount ?? ""}
              inputMode="decimal"
              pattern="[0-9]{1,15}([.][0-9]{1,3})?"
              placeholder="0.000"
              maxLength={19}
              required
              className={fieldClass}
            />
          </label>

          <label className="grid gap-2">
            تاريخ الحركة
            <input
              type="date"
              name="transaction_date"
              defaultValue={draft?.transaction_date ?? today}
              max={today}
              required
              className={fieldClass}
            />
          </label>

          <label className="grid gap-2">
            الرقم المرجعي (اختياري)
            <input
              name="reference_no"
              defaultValue={draft?.reference_no ?? ""}
              maxLength={200}
              className={fieldClass}
            />
          </label>

          <label className="grid gap-2 md:col-span-3">
            البيان
            <textarea
              name="description"
              defaultValue={draft?.description ?? ""}
              maxLength={1000}
              required
              rows={3}
              className={fieldClass}
            />
          </label>

          {editing && (
            <label className="grid gap-2 md:col-span-3">
              سبب التعديل (إلزامي)
              <textarea
                name="reason"
                minLength={3}
                maxLength={500}
                required
                rows={2}
                className={fieldClass}
              />
            </label>
          )}

          <div className="text-sm text-slate-600 md:col-span-3">
            الفترات المالية المفتوحة:
            {openPeriods.length === 0 ? (
              <p>لا توجد فترة متاحة للتسجيل.</p>
            ) : openPeriods.map(p => (
              <p key={p.id}>
                {p.period_name}: {p.start_date} - {p.end_date}
              </p>
            ))}
            <p>يجب اختيار حساب بنكي عند استخدام BenefitPay.</p>
          </div>

          <button
            type="submit"
            className="rounded-lg bg-blue-700 px-5 py-3 font-bold text-white" data-management-button-tone="success"
          >
            {editing ? "حفظ التعديلات" : isIncome ? "حفظ مسودة الإيراد" : "حفظ مسودة المصروف"}
          </button>
        </fieldset>
        <HouseholdDialogPending />
      </form>
      </HouseholdActionDialog>
    </section>
  );
}