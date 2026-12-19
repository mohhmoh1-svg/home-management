import HouseholdActionDialog, { HouseholdDialogPending } from "../HouseholdActionDialog";

import Link from "next/link";
import { redirect } from "next/navigation";

import {
  requireHouseholdFinancialAccess
} from "../../../../lib/household-financial-access";

import {
  getHouseholdActivationStatus
} from "../../../../lib/household-financial-activation";

import { controlFinancialExecution } from "./actions";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const labels: Record<string, string> = {
  activate: "التفعيل الأول",
  reactivate: "إعادة التفعيل",
  stop: "الإيقاف"
};

const messages: Record<string, string> = {
  approved: "تم اعتماد الأرصدة الافتتاحية.",
  revoked: "تم إلغاء الاعتماد مع حفظ السجل.",
  activated: "تم تفعيل التنفيذ المالي.",
  stopped: "تم إيقاف التنفيذ المالي.",
  invalid: "يرجى استكمال البيانات والتأكيد.",
  failed: "تعذر تأكيد العملية. تحقق من الحالة قبل إعادة المحاولة."
};

function Confirmation() {
  return (
    <div className="grid gap-3">
      <textarea
        name="reason"
        placeholder="سبب الإجراء"
        minLength={3}
        maxLength={500}
        required
        className="rounded-lg border p-3"
      />
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          name="confirmed"
          value="yes"
          required
        />
        أؤكد صحة البيانات وأوافق على تنفيذ الإجراء
      </label>
    </div>
  );
}

export default async function ActivationPage({
  searchParams
}: {
  searchParams: Promise<{ result?: string }>
}) {
  try {
    await requireHouseholdFinancialAccess();
  } catch {
    redirect("/dashboard");
  }

  const params = await searchParams;
  const state = await getHouseholdActivationStatus()
    .catch(() => null);

  if (!state) {
    return (
      <main dir="rtl" className="p-8">
        <p>تعذر تحميل حالة التنفيذ المالي.</p>
        <Link href="/dashboard/financial">العودة</Link>
      </main>
    );
  }

  const globalEnabled =
    process.env.HOUSEHOLD_FINANCIAL_OPERATIONS_ENABLED === "true";

  const canApprove =
    globalEnabled &&
    process.env.HOUSEHOLD_OPENING_APPROVAL_ENABLED === "true" &&
    !state.opening_balances_approved &&
    !state.financial_execution_enabled &&
    !state.previously_activated;

  const canRevoke =
    globalEnabled &&
    process.env.HOUSEHOLD_OPENING_REVOCATION_ENABLED === "true" &&
    state.opening_balances_approved &&
    !state.previously_activated &&
    !state.financial_execution_enabled;

  const canActivate =
    globalEnabled &&
    process.env.HOUSEHOLD_ACTIVATION_ENABLED === "true" &&
    state.activation_date_reached &&
    state.opening_balances_approved &&
    !state.financial_execution_enabled;

  const canStop =
    process.env.HOUSEHOLD_EMERGENCY_STOP_ENABLED === "true" &&
    state.financial_execution_enabled;

  const controls = [
    {
      mode: "revoke",
      label: "إلغاء الاعتماد",
      enabled: canRevoke
    },
    {
      mode: "activate",
      label: state.previously_activated
        ? "إعادة التفعيل المالي"
        : "التفعيل المالي",
      enabled: canActivate
    },
    {
      mode: "stop",
      label: "الإيقاف الطارئ",
      enabled: canStop
    }
  ];

  return (
    <main dir="rtl"
      className="min-h-screen bg-slate-100 p-8 text-slate-900">

      <header className="mb-6 flex flex-wrap justify-between gap-4">
        <h1 className="text-3xl font-bold">
          اعتماد الأرصدة والتحكم بالتنفيذ المالي
        </h1>
        <Link href="/dashboard/financial"
          className="rounded-lg bg-slate-700 px-5 py-3 text-white">
          العودة إلى الإدارة المالية
        </Link>
      </header>

      <section className="mb-6 grid gap-4 rounded-xl bg-white p-6 shadow">
        <p>التنفيذ المالي: {state.financial_execution_enabled
          ? "مفعل" : "مغلق"}</p>
        <p>الأرصدة الافتتاحية: {state.opening_balances_approved
          ? "معتمدة" : "غير معتمدة"}</p>
        <p>اكتمال الترحيل: {state.opening_posting_completed
          ? "مكتمل" : "غير مكتمل"}</p>
        <p>تاريخ السماح بالتفعيل: {state.activation_allowed_from}</p>
        <p>تاريخ الأرصدة: {state.opening_date ?? "غير محدد"}</p>
      </section>

      {params.result && messages[params.result] && (
        <p className="mb-6 rounded-lg bg-white p-4 font-bold">
          {messages[params.result]}
        </p>
      )}

      <section className="mb-6 rounded-xl bg-white p-6 shadow">
        <h2 className="mb-4 text-xl font-bold">
          الاعتماد الجماعي للأرصدة
        </h2>

        <Link href="/dashboard/financial/opening-balances"
          className="text-blue-700 underline">
          مراجعة وتصحيح المسودات الافتتاحية
        </Link>

        <p className="my-4 rounded-lg bg-amber-50 p-4">
          يجب مراجعة الأرصدة الفعلية وتأكيد كل حساب.
          عدم وجود مسودة لا يعني أن الرصيد صفر.
        </p>

        {!state.opening_balances_approved ? (
          <HouseholdActionDialog title="الاعتماد الجماعي للأرصدة" triggerLabel="مراجعة واعتماد الأرصدة" size="wide" disabled={!canApprove}>
            <form action={controlFinancialExecution}>
            <input type="hidden" name="mode" value="approve" />

            <fieldset disabled={!canApprove}
              className="grid gap-4 disabled:opacity-50">

              <label className="grid gap-2">
                التاريخ الموحد للأرصدة
                <input type="date" name="opening_date"
                  required className="rounded-lg border p-3" />
              </label>

              <div className="overflow-x-auto">
                <table className="w-full text-right">
                  <thead className="bg-slate-800 text-white">
                    <tr>
                      <th className="p-3">الحساب</th>
                      <th className="p-3">المسودة الحالية</th>
                      <th className="p-3">الرصيد المؤكد (د.ب)</th>
                      <th className="p-3">التأكيد</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.accounts.map(a => (
                      <tr key={a.account_id} className="border-b">
                        <td className="p-3">
                          {a.account_code} - {a.account_name}
                        </td>
                        <td className="p-3">
                          {a.draft_count > 0
                            ? a.draft_amount : "غير مسجل"}
                        </td>
                        <td className="p-3">
                          <input
                            name={"amount_" + a.account_id}
                            inputMode="decimal"
                            required
                            placeholder="أدخل الرصيد الفعلي"
                            className="rounded-lg border p-2"
                          />
                        </td>
                        <td className="p-3">
                          <label>
                            <input
                              type="checkbox"
                              name={"confirm_" + a.account_id}
                              value="yes"
                              required
                            /> تم التحقق
                          </label>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <Confirmation />

              <button className="rounded-lg bg-blue-700 p-3 text-white" data-management-button-tone="success">
                {canApprove ? "اعتماد جميع الأرصدة" : "الاعتماد مغلق"}
              </button>
            </fieldset>
            <HouseholdDialogPending />
          </form>
          </HouseholdActionDialog>
        ) : (
          <div className="grid gap-2">
            {state.approved_accounts.map(a => (
              <p key={a.account_id} className="border-b p-3">
                {a.account_code} - {a.account_name}: {a.amount} د.ب
              </p>
            ))}
          </div>
        )}
      </section>

      <div className="mb-6 grid gap-4 lg:grid-cols-3">
        {controls.map(c => (
          <section key={c.mode}
            className="rounded-xl bg-white p-5 shadow">
            <h2 className="mb-4 text-xl font-bold">{c.label}</h2>

            <HouseholdActionDialog title={c.label} disabled={!c.enabled}>
              <form action={controlFinancialExecution}>
              <input type="hidden" name="mode" value={c.mode} />
              <input type="hidden" name="approval_id"
                value={state.approval_id ?? ""} />

              <fieldset disabled={!c.enabled}
                className="grid gap-4 disabled:opacity-50">
                <Confirmation />
                <button className="rounded-lg bg-slate-800 p-3 text-white">
                  {c.enabled ? c.label : c.label + " - مغلق"}
                </button>
              </fieldset>
              <HouseholdDialogPending />
            </form>
            </HouseholdActionDialog>
          </section>
        ))}
      </div>

      <section className="rounded-xl bg-white p-6 shadow">
        <h2 className="mb-4 text-xl font-bold">
          سجل التفعيل والإيقاف
        </h2>

        {state.history.length === 0 && (
          <p>لا توجد إجراءات تشغيل مسجلة.</p>
        )}

        {state.history.map(h => (
          <div key={h.id} className="border-b p-3">
            <p className="font-bold">
              {labels[h.operation] ?? h.operation}
            </p>
            <p>{h.applied_at}</p>
            <p>{h.reason}</p>
          </div>
        ))}
      </section>
    </main>
  );
}