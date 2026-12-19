import HouseholdActionDialog, { HouseholdDialogPending } from "../HouseholdActionDialog";

import { createFinancialPeriod } from "./actions";
import PeriodControlForm from "./period-control-form";
import {
  getPeriodControlStatus
} from "../../../../lib/household-financial-period-control";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  requireHouseholdFinancialAccess
} from "../../../../lib/household-financial-access";
import {
  listHouseholdFinancialPeriods,
  type FinancialPeriod
} from "../../../../lib/household-financial-periods";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const statusLabels: Record<string, string> = {
  open: "مفتوحة",
  closed: "مغلقة",
  draft: "مسودة",
};

export default async function FinancialPeriodsPage({
  searchParams
}: {
  searchParams: Promise<{ result?: string }>
}) {
  const params = await searchParams;

  const creationEnabled =
    process.env.HOUSEHOLD_FINANCIAL_OPERATIONS_ENABLED === "true" &&
    process.env.HOUSEHOLD_PERIOD_CREATION_ENABLED === "true";
  try {
    await requireHouseholdFinancialAccess();
  } catch {
    redirect("/dashboard");
  }

  let periods: FinancialPeriod[] = [];
  let loaded = false;

  const control =
    await getPeriodControlStatus().catch(() => null);

  try {
    periods = await listHouseholdFinancialPeriods();
    loaded = true;
  } catch {
    loaded = false;
  }

  return (
    <main dir="rtl" className="min-h-screen bg-slate-100 p-8 text-slate-900">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold">
          الفترات المالية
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
          ? "إنشاء الفترات متاح وفق الصلاحيات المعتمدة."
          : "إنشاء الفترات المالية مغلق حاليًا."}
      </div>

      <div className="mb-6 rounded-xl border bg-white p-4">
        <h2 className="mb-2 font-bold">
          التحكم في الفترات المحاسبية
        </h2>

        <p>
          إغلاق الفترات: {control?.closureEnabled
            ? "متاح وفق الشروط"
            : "مغلق"}
        </p>

        <p>
          إعادة فتح الفترات: {control?.reopeningEnabled
            ? "متاح وفق الشروط"
            : "مغلق"}
        </p>

        <p className="mt-2 text-sm text-slate-600">
          جميع الإجراءات تخضع للتحقق المالي والتوثيق.
        </p>
      </div>

      {params.result === "closed" && (
        <p className="mb-6 rounded-xl bg-green-100 p-4 text-green-800">
          تم إغلاق الفترة المالية بنجاح.
        </p>
      )}

      {params.result === "reopened" && (
        <p className="mb-6 rounded-xl bg-green-100 p-4 text-green-800">
          تمت إعادة فتح الفترة المالية بنجاح.
        </p>
      )}

      {params.result === "control_invalid" && (
        <p className="mb-6 rounded-xl bg-red-100 p-4 text-red-800">
          بيانات الإجراء أو السبب أو التأكيد غير مكتملة.
        </p>
      )}

      {params.result === "control_locked" && (
        <p className="mb-6 rounded-xl bg-amber-100 p-4 text-amber-900">
          صلاحية تنفيذ الإجراء مغلقة.
        </p>
      )}

      {params.result === "control_ineligible" && (
        <p className="mb-6 rounded-xl bg-red-100 p-4 text-red-800">
          حالة الفترة أو تاريخها لا يسمحان بالإجراء.
        </p>
      )}

      {params.result === "control_failed" && (
        <p className="mb-6 rounded-xl bg-red-100 p-4 text-red-800">
          تعذر تأكيد الإجراء. تحقق من حالة الفترة والمسودات
          والقيود المحاسبية قبل إعادة المحاولة.
        </p>
      )}

      {params.result === "created" && (
        <p className="mb-6 rounded-xl bg-green-100 p-4 text-green-800">
          تم إنشاء الفترة المالية بنجاح.
        </p>
      )}

      {params.result === "invalid" && (
        <p className="mb-6 rounded-xl bg-red-100 p-4 text-red-800">
          يرجى التحقق من اسم الفترة والتواريخ.
        </p>
      )}

      {params.result === "overlap" && (
        <p className="mb-6 rounded-xl bg-red-100 p-4 text-red-800">
          الفترة تتداخل مع فترة مالية موجودة.
        </p>
      )}

      {params.result === "failed" && (
        <p className="mb-6 rounded-xl bg-red-100 p-4 text-red-800">
          تعذر تأكيد إنشاء الفترة. تحقق من القائمة قبل إعادة المحاولة.
        </p>
      )}

      {loaded && (
        <section className="mb-6 rounded-xl bg-white p-6 shadow">
          <h2 className="mb-4 text-xl font-bold">
            إنشاء فترة مالية
          </h2>

          <HouseholdActionDialog title="إنشاء فترة مالية" disabled={!creationEnabled} size="wide">
            <form action={createFinancialPeriod}>
            <fieldset
              disabled={!creationEnabled}
              className="grid gap-4 disabled:opacity-50 md:grid-cols-3"
            >
              <label className="grid gap-2">
                اسم الفترة المالية
                <input
                  name="period_name"
                  required
                  maxLength={200}
                  className="rounded-lg border p-3"
                />
              </label>

              <label className="grid gap-2">
                تاريخ البداية
                <input
                  type="date"
                  name="start_date"
                  required
                  className="rounded-lg border p-3"
                />
              </label>

              <label className="grid gap-2">
                تاريخ النهاية
                <input
                  type="date"
                  name="end_date"
                  required
                  className="rounded-lg border p-3"
                />
              </label>

              <p className="text-sm text-slate-600 md:col-span-3">
                تنشأ الفترة بحالة مفتوحة تلقائيا.
                لا يسمح بتداخل الفترات المالية.
              </p>

              <button
                type="submit"
                className="rounded-lg bg-blue-700 px-5 py-3 font-bold text-white" data-management-button-tone="success"
              >
                إنشاء الفترة المالية
              </button>
            </fieldset>
            <HouseholdDialogPending />
          </form>
          </HouseholdActionDialog>
        </section>
      )}

      {!loaded ? (
        <p className="rounded-xl bg-white p-6 font-bold text-red-700">
          تعذر تحميل الفترات المالية.
        </p>
      ) : (
        <>
          <div className="mb-6 rounded-xl bg-white p-5 shadow">
            <p className="text-slate-500">
              إجمالي الفترات المالية
            </p>
            <p className="mt-2 text-2xl font-bold">
              {periods.length}
            </p>
          </div>

          <div className="overflow-x-auto rounded-xl bg-white shadow">
            <table className="w-full text-right">
              <thead className="bg-slate-800 text-white">
                <tr>
                  {[
                    "اسم الفترة",
                    "تاريخ البداية",
                    "تاريخ النهاية",
                    "الحالة",
                    "تاريخ الإغلاق",
                    "الإجراءات",
                  ].map(label => (
                    <th key={label} className="p-4">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {periods.map(period => (
                  <tr key={period.id} className="border-b hover:bg-slate-50">
                    <td className="p-4 font-bold">
                      {period.period_name}
                    </td>
                    <td className="p-4">
                      {period.start_date}
                    </td>
                    <td className="p-4">
                      {period.end_date}
                    </td>
                    <td className="p-4 font-bold">
                      {statusLabels[period.status] ?? period.status}
                    </td>
                    <td className="p-4">
                      {period.closed_at
                        ? new Date(period.closed_at).toLocaleString("ar-BH", {
                            timeZone: "Asia/Bahrain"
                          })
                        : "—"}
                    </td>

                    <td className="p-4">
                      {(period.status === "open" ||
                        period.status === "closed") && (
                        <PeriodControlForm
                          periodId={period.id}
                          periodName={period.period_name}
                          operation={
                            period.status === "open"
                              ? "close"
                              : "reopen"
                          }
                          enabled={
                            period.status === "open"
                              ? control?.closureEnabled === true &&
                                period.end_date < control.today
                              : control?.reopeningEnabled === true
                          }
                          disabledReason={
                            !control?.ready
                              ? "التنفيذ المالي أو الترحيل الافتتاحي غير مكتمل."
                              : period.status === "open" &&
                                !control.closureEnabled
                              ? "صلاحية الإغلاق مغلقة."
                              : period.status === "closed" &&
                                !control.reopeningEnabled
                              ? "صلاحية إعادة الفتح مغلقة."
                              : "لم تنته الفترة المالية بعد."
                          }
                        />
                      )}
                    </td>
                  </tr>
                ))}

                {periods.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-10 text-center text-slate-500">
                      لا توجد فترات مالية مسجلة حتى الآن.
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