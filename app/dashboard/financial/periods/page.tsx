import { createFinancialPeriod } from "./actions";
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
          ? "إنشاء الفترات متاح. التعديل والإغلاق غير متاحين."
          : "إنشاء الفترات المالية مغلق حاليًا."}
      </div>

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
                className="rounded-lg bg-blue-700 px-5 py-3 font-bold text-white"
              >
                إنشاء الفترة المالية
              </button>
            </fieldset>
          </form>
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
                  </tr>
                ))}

                {periods.length === 0 && (
                  <tr>
                    <td colSpan={5} className="p-10 text-center text-slate-500">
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