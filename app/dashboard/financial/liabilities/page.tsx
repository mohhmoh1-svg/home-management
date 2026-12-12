import Link from "next/link";
import { redirect } from "next/navigation";

import { requireHouseholdFinancialAccess } from "../../../../lib/household-financial-access";
import { getHouseholdFinancialReadiness } from "../../../../lib/household-financial-service";
import { getHouseholdPool } from "../../../../lib/household-db";

import {
  listHouseholdLiabilities,
  listHouseholdLiabilityInstallments
} from "../../../../lib/household-financial-liabilities";

import {
  createLiability,
  updateLiability,
  saveInstallments,
  recognizeLiability,
  initializeFinancingCategory
} from "./actions";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const field = "w-full rounded-lg border border-slate-300 bg-white p-3";
const panel = "rounded-xl bg-white p-6 shadow";
const button = "rounded-lg bg-blue-700 px-5 py-3 text-white disabled:opacity-40";
const amountPattern = "[0-9]{1,15}([.][0-9]{1,3})?";

function enabled(flag: string) {
  return process.env.HOUSEHOLD_FINANCIAL_OPERATIONS_ENABLED === "true"
    && process.env[flag] === "true";
}

export default async function LiabilitiesPage({
  searchParams
}: {
  searchParams: Promise<{ result?: string; id?: string }>
}) {
  try {
    await requireHouseholdFinancialAccess();
  } catch {
    redirect("/dashboard");
  }

  const params = await searchParams;

  let liabilities: Record<string, any>[] = [];
  let installments: Record<string, any>[] = [];
  let accounts: Record<string, any>[] = [];
  let categories: Record<string, any>[] = [];
  let ready = false;
  let loaded = false;

  try {
    const { readiness } = await getHouseholdFinancialReadiness();

    ready = readiness.financial_execution_enabled === false;

    const pool = getHouseholdPool();

    liabilities = await listHouseholdLiabilities();

    accounts = (
      await pool.query(
        "SELECT * FROM household.list_financial_accounts()"
      )
    ).rows;

    categories = (
      await pool.query(
        "SELECT * FROM household.list_financial_categories()"
      )
    ).rows;

    const selected = liabilities.find(l => l.id === params.id);

    if (selected) {
      installments =
        await listHouseholdLiabilityInstallments(selected.id);
    }

    loaded = true;
  } catch {
    ready = false;
  }

  const selected = liabilities.find(l => l.id === params.id);

  const editable = ready && loaded &&
    selected?.status === "draft";

  const unlinked = editable &&
    !selected?.recognition_transaction_id;

  const leafAccounts = accounts.filter(a =>
    a.active &&
    !a.is_system &&
    ["asset", "expense"].includes(a.account_type) &&
    !accounts.some(child => child.parent_id === a.id)
  );

  const financingReady = categories.some(c =>
    c.category_code === "50018" &&
    c.category_type === "expense" &&
    c.category_name === "فوائد وتكاليف التمويل" &&
    c.active &&
    accounts.some(a =>
      a.id === c.account_id &&
      a.account_code === "50018" &&
      a.active
    )
  );

  const messages: Record<string, string> = {
    saved: "تم الحفظ بنجاح.",
    failed: "تعذر الحفظ. تحقق من البيانات والصلاحيات.",
    invalid: "البيانات المدخلة غير صالحة.",
    locked: "العملية مغلقة حالياً.",
    category_ready: "تصنيف فوائد التمويل جاهز."
  };

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bahrain",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());

  return (
    <main dir="rtl" className="min-h-screen space-y-6 bg-slate-100 p-8 text-slate-900">

      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold">
          إدارة الالتزامات المالية
        </h1>

        <Link href="/dashboard/financial"
          className="rounded-lg bg-slate-700 px-5 py-3 text-white">
          العودة إلى الإدارة المالية
        </Link>
      </header>

      <div className="rounded-xl border border-amber-300 bg-amber-50 p-5">
        الترحيل والسداد الفعلي مغلقان.
        جميع العمليات المتاحة تخص المسودات فقط.
      </div>

      {!loaded && (
        <div className="rounded-lg bg-red-50 p-4 text-red-800">
          تعذر تحميل بيانات الالتزامات.
        </div>
      )}

      {params.result && messages[params.result] && (
        <div className="rounded-lg border bg-white p-4">
          {messages[params.result]}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-4">
        {[
          ["إجمالي الالتزامات", liabilities.length],
          ["المسودات", liabilities.filter(l => l.status === "draft").length],
          ["الإثباتات المعدة", liabilities.filter(l => l.recognition_status === "draft").length],
          ["الإثباتات المرحلة", liabilities.filter(l => l.recognition_status === "posted").length]
        ].map(([label, count]) => (
          <section key={String(label)} className={panel}>
            <p className="text-slate-500">{label}</p>
            <p className="mt-2 text-2xl font-bold">
              {loaded ? count : "—"}
            </p>
          </section>
        ))}
      </div>

      <section className={panel}>
        <h2 className="mb-4 text-xl font-bold">تصنيف فوائد التمويل</h2>

        <p className="mb-4">
          {loaded
            ? financingReady ? "جاهز" : "غير مسجل"
            : "تعذر التحقق"}
        </p>

        {!financingReady && (
          <form action={initializeFinancingCategory}>
            <input type="hidden" name="confirm" value="yes" />
            <button className={button}
              disabled={!ready || !loaded ||
                !enabled("HOUSEHOLD_FINANCING_CATEGORY_ENABLED") ||
                !enabled("HOUSEHOLD_CATEGORY_CREATION_ENABLED")}>
              إنشاء تصنيف 50018
            </button>
          </form>
        )}
      </section>

      <section className={panel}>
        <h2 className="mb-4 text-xl font-bold">تسجيل التزام جديد</h2>

        <form action={createLiability}>
          <fieldset
            disabled={!ready || !loaded ||
              !enabled("HOUSEHOLD_LIABILITY_CREATION_ENABLED")}
            className="grid gap-4 md:grid-cols-2 disabled:opacity-60">

            <label>اسم الالتزام
              <input className={field} name="liability_name"
                maxLength={200} required />
            </label>

            <label>الجهة الدائنة
              <input className={field} name="creditor_name"
                maxLength={200} required />
            </label>

            <label>أصل الدين
              <input className={field} name="original_amount"
                inputMode="decimal" pattern={amountPattern} required />
            </label>

            <label>أصل الدين المسدد سابقاً
              <input className={field} name="previously_paid_principal"
                inputMode="decimal" pattern={amountPattern}
                defaultValue="0" required />
            </label>

            <label>تاريخ بداية الالتزام
              <input className={field} name="start_date"
                type="date" max={today} required />
            </label>

            <label>نوع الالتزام
              <select className={field} name="parent_account_code">
                <option value="2100">دين أو ذمة مستحقة</option>
                <option value="2200">قرض أو أقساط</option>
              </select>
            </label>

            <label>مصدر الالتزام
              <select className={field} name="origin_type">
                <option value="opening_balance">التزام سابق</option>
                <option value="new_liability">التزام جديد</option>
              </select>
            </label>

            <label>طريقة السداد
              <select className={field} name="repayment_type">
                <option value="single">دفعة واحدة</option>
                <option value="installments">أقساط</option>
              </select>
            </label>

            <label className="md:col-span-2">ملاحظات
              <textarea className={field} name="notes" maxLength={2000} />
            </label>

            <button className={button}>حفظ مسودة الالتزام</button>
          </fieldset>
        </form>
      </section>

      <section className={panel}>
        <h2 className="mb-4 text-xl font-bold">الالتزامات المسجلة</h2>

        {loaded && liabilities.length === 0 && (
          <p>لا توجد التزامات مسجلة.</p>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-right text-sm">
            <thead className="bg-slate-100">
              <tr>
                {[
                  "الالتزام", "الدائن", "الحساب",
                  "أصل الدين", "المسدد سابقاً",
                  "المتبقي عند التسجيل", "الرصيد المرحل",
                  "الأقساط", "الإثبات", "الإدارة"
                ].map(h => (
                  <th key={h} className="p-3">{h}</th>
                ))}
              </tr>
            </thead>

            <tbody>
              {liabilities.map(l => (
                <tr key={l.id} className="border-b">
                  <td className="p-3">{l.liability_name}</td>
                  <td className="p-3">{l.creditor_name}</td>
                  <td className="p-3">{l.account_code}</td>
                  <td className="p-3">{l.original_amount}</td>
                  <td className="p-3">{l.previously_paid_principal}</td>
                  <td className="p-3">{l.initial_outstanding_principal}</td>
                  <td className="p-3">{l.outstanding_principal}</td>
                  <td className="p-3">{l.installment_count}</td>
                  <td className="p-3">
                    {l.recognition_status === "posted" ? "مرحل" :
                     l.recognition_status === "draft" ? "مسودة" :
                     l.recognition_status === "cancelled" ? "ملغى" :
                     "غير معد"}
                  </td>
                  <td className="p-3">
                    <Link className="text-blue-700 underline"
                      href={"/dashboard/financial/liabilities?id=" + l.id}>
                      إدارة
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {selected && loaded && (
        <>
          <section className={panel}>
            <h2 className="mb-4 text-xl font-bold">
              تعديل بيانات: {selected.liability_name}
            </h2>

            <form action={updateLiability}>
              <fieldset disabled={!editable ||
                !enabled("HOUSEHOLD_LIABILITY_UPDATE_ENABLED")}
                className="grid gap-4 md:grid-cols-2 disabled:opacity-60">

                <input type="hidden" name="liability_id" value={selected.id} />

                <label>اسم الالتزام
                  <input className={field} name="liability_name"
                    defaultValue={selected.liability_name}
                    maxLength={200} required />
                </label>

                <label>الدائن
                  <input className={field} name="creditor_name"
                    defaultValue={selected.creditor_name}
                    maxLength={200} required />
                </label>

                <label>الملاحظات
                  <textarea className={field} name="notes"
                    defaultValue={selected.notes ?? ""} maxLength={2000} />
                </label>

                <label>سبب التعديل
                  <input className={field} name="reason"
                    minLength={3} maxLength={500} required />
                </label>

                <button className={button}>حفظ التعديل</button>
              </fieldset>
            </form>
          </section>

          <section className={panel}>
            <h2 className="mb-4 text-xl font-bold">جدول الأقساط</h2>

            <p className="mb-3">
              أصل الدين المطلوب جدولته:
              {" "}{selected.initial_outstanding_principal} د.ب
            </p>

            <div className="mb-4 overflow-x-auto">
              <table className="w-full text-right text-sm">
                <thead className="bg-slate-100">
                  <tr>
                    {["القسط", "الاستحقاق", "الأصل", "الفائدة", "الرسوم", "الإجمالي"]
                      .map(h => <th key={h} className="p-3">{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {installments.map(i => (
                    <tr key={i.id} className="border-b">
                      {[
                        i.installment_no, i.due_date,
                        i.principal_amount, i.interest_amount,
                        i.fee_amount, i.total_amount
                      ].map((v, index) => (
                        <td key={index} className="p-3">{v}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <form action={saveInstallments}>
              <fieldset disabled={!unlinked ||
                !enabled("HOUSEHOLD_LIABILITY_INSTALLMENTS_ENABLED")}
                className="space-y-4 disabled:opacity-60">

                <input type="hidden" name="liability_id" value={selected.id} />

                <p>كل سطر يمثل قسطاً بالترتيب التالي:</p>
                <p>تاريخ الاستحقاق، أصل الدين، الفائدة، الرسوم</p>

                <textarea
                  dir="ltr"
                  className={field}
                  name="installments"
                  rows={7}
                  maxLength={100000}
                  placeholder="2027-01-31,100.000,5.000,0.000"
                  defaultValue={installments.map(i =>
                    [
                      i.due_date, i.principal_amount,
                      i.interest_amount, i.fee_amount
                    ].join(",")
                  ).join("\n")}
                  required />

                <label>سبب تعديل الجدول
                  <input className={field} name="reason"
                    minLength={3} maxLength={500}
                    required={installments.length > 0} />
                </label>

                <button className={button}>حفظ جدول الأقساط</button>
              </fieldset>
            </form>
          </section>

          <section className={panel}>
            <h2 className="mb-4 text-xl font-bold">الإثبات المحاسبي</h2>

            <form action={recognizeLiability}>
              <fieldset disabled={!unlinked ||
                installments.length === 0 ||
                !enabled("HOUSEHOLD_LIABILITY_RECOGNITION_ENABLED")}
                className="grid gap-4 md:grid-cols-2 disabled:opacity-60">

                <input type="hidden" name="liability_id" value={selected.id} />

                <label>تاريخ الإثبات
                  <input className={field} name="transaction_date"
                    type="date" min={selected.start_date}
                    max={today} required />
                </label>

                <label>نوع الإثبات
                  <select className={field} name="recognition_type">
                    {selected.origin_type === "opening_balance" ? (
                      <option value="opening_balance">رصيد افتتاحي</option>
                    ) : (
                      <>
                        <option value="cash_loan">قرض نقدي</option>
                        <option value="credit_purchase">شراء آجل</option>
                      </>
                    )}
                  </select>
                </label>

                {selected.origin_type !== "opening_balance" && (
                  <>
                    <label>الحساب المقابل
                      <select className={field} name="counterpart_account_id" required>
                        <option value="">اختر الحساب</option>
                        {leafAccounts.map(a => (
                          <option key={a.id} value={a.id}>
                            {a.account_code} - {a.account_name}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label>تصنيف المصروف عند الشراء الآجل
                      <select className={field} name="category_id">
                        <option value="">بدون تصنيف</option>
                        {categories.filter(c =>
                          c.active && c.category_type === "expense"
                        ).map(c => (
                          <option key={c.id} value={c.id}>
                            {c.category_name}
                          </option>
                        ))}
                      </select>
                    </label>
                  </>
                )}

                <button className={button}>إنشاء مسودة الإثبات</button>
              </fieldset>
            </form>
          </section>

          <section className={panel}>
            <h2 className="mb-3 text-xl font-bold">السداد</h2>
            <p className="text-red-700">
              مغلق حتى استكمال واعتماد التكامل المحاسبي.
            </p>
          </section>
        </>
      )}
    </main>
  );
}