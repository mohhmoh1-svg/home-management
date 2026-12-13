import Link from "next/link";

import {
  getHouseholdDashboardSummary
} from "../../../lib/household-financial-dashboard";

function Amount({ value }: { value: string }) {
  return (
    <span dir="ltr" className="inline-block tabular-nums">
      {value}
    </span>
  );
}

function Metric({
  label,
  value,
  detail,
  tone = "text-slate-900"
}: {
  label: string;
  value: string;
  detail?: string;
  tone?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-sm text-slate-600">{label}</p>

      <p className={`mt-3 text-2xl font-bold ${tone}`}>
        <Amount value={value} />
      </p>

      <p className="mt-1 text-xs text-slate-500">
        دينار بحريني
      </p>

      {detail && (
        <p className="mt-3 text-sm text-slate-600">
          {detail}
        </p>
      )}
    </div>
  );
}

export default async function FinancialDashboardSummary() {
  const data =
    await getHouseholdDashboardSummary().catch(() => null);

  if (!data) {
    return (
      <section className="mb-8 rounded-xl border border-red-200 bg-red-50 p-5 text-red-800">
        تعذر تحميل الملخص المالي. لا يمكن اعتبار الأرصدة صفراً.
      </section>
    );
  }

  const f = data.financial;
  const i = data.installments;

  const statusLabels = {
    overdue: "متأخر",
    due_today: "مستحق اليوم",
    upcoming: "قادم"
  };

  const statusColors = {
    overdue: "text-red-700 bg-red-50",
    due_today: "text-amber-800 bg-amber-50",
    upcoming: "text-blue-700 bg-blue-50"
  };

  const absolute = (value: string) => {
    const n = BigInt(value.replace(".", ""));
    return n < BigInt("0") ? -n : n;
  };

  const max = f.monthly_comparison.reduce(
    (largest, month) => {
      const income = absolute(month.income);
      const expense = absolute(month.expenses);

      return [largest, income, expense].reduce(
        (a, b) => a > b ? a : b
      );
    },
    BigInt("0")
  );

  const width = (value: string) =>
    max === BigInt("0")
      ? "0%"
      : `${Number(absolute(value) * BigInt("10000") / max) / 100}%`;

  return (
    <section className="mb-8 space-y-6">

      <div>
        <h2 className="text-2xl font-bold">
          الملخص المالي
        </h2>

        <p className="mt-2 text-sm text-slate-600">
          حتى تاريخ {f.as_of_date} — الحركات المرحلة فقط
          بما فيها القيود العكسية.
        </p>
      </div>

      {f.posted_transactions === 0 && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800">
          لا توجد حركات مالية مرحلة حتى الآن.
          الأرصدة المعروضة لا تشمل المسودات أو الأرصدة غير المرحلة.
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          label="إجمالي السيولة"
          value={f.total_liquidity}
          tone="text-blue-700"
        />

        <Metric
          label="رصيد الصندوق النقدي"
          value={f.cash_balance}
        />

        <Metric
          label="أرصدة البنوك"
          value={f.bank_balance}
        />

        <Metric
          label="الالتزامات المحاسبية القائمة"
          value={f.total_liabilities}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Metric
          label="إيرادات الشهر"
          value={f.monthly_income}
          detail={f.current_month}
          tone="text-green-700"
        />

        <Metric
          label="مصروفات الشهر"
          value={f.monthly_expenses}
          detail={f.current_month}
          tone="text-red-700"
        />

        <Metric
          label="صافي الفائض أو العجز الشهري"
          value={f.monthly_surplus_or_deficit}
          detail={f.current_month}
          tone={
            f.monthly_surplus_or_deficit.startsWith("-")
              ? "text-red-700"
              : "text-green-700"
          }
        />
      </div>

      <section className="rounded-xl bg-white p-6 shadow-sm">
        <h3 className="text-xl font-bold">
          المقارنة الشهرية
        </h3>

        <p className="mt-2 text-sm text-slate-600">
          آخر 12 شهراً، بما فيها الشهر الحالي حتى اليوم.
        </p>

        <div className="my-4 flex flex-wrap gap-5 text-sm">
          <span className="text-green-700">● الإيرادات</span>
          <span className="text-red-700">● المصروفات</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right text-sm">
            <thead className="bg-slate-100">
              <tr>
                <th className="p-3">الشهر</th>
                <th className="p-3">الإيرادات</th>
                <th className="p-3">المصروفات</th>
                <th className="p-3">الفائض / العجز</th>
                <th className="min-w-36 p-3">المقارنة</th>
              </tr>
            </thead>

            <tbody>
              {f.monthly_comparison.map(month => (
                <tr key={month.month}
                  className={`border-b ${
                    month.month === f.current_month
                      ? "bg-blue-50 font-bold"
                      : ""
                  }`}>
                  <td className="p-3">{month.month}</td>
                  <td className="p-3 text-green-700">
                    <Amount value={month.income} />
                  </td>
                  <td className="p-3 text-red-700">
                    <Amount value={month.expenses} />
                  </td>
                  <td className="p-3">
                    <Amount value={month.surplus_or_deficit} />
                  </td>
                  <td className="p-3">
                    <div className="space-y-1">
                      <div className="h-2 rounded bg-slate-100">
                        <div
                          className="h-2 rounded bg-green-600"
                          style={{ width: width(month.income) }}
                        />
                      </div>
                      <div className="h-2 rounded bg-slate-100">
                        <div
                          className="h-2 rounded bg-red-500"
                          style={{ width: width(month.expenses) }}
                        />
                      </div>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="mt-3 text-xs text-slate-500">
          أطوال الأشرطة تمثل القيمة المطلقة،
          بينما تظهر الإشارة المحاسبية في المبالغ الرقمية.
        </p>
      </section>

      <section>
        <h3 className="mb-2 text-xl font-bold">
          الأقساط والاستحقاقات
        </h3>

        <p className="mb-4 text-sm text-slate-600">
          الالتزامات النشطة: {i.active_liabilities}
          {" — "}
          الأقساط غير المسددة بالكامل: {i.outstanding_count}
        </p>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <Metric
            label="الأقساط المتأخرة"
            value={i.overdue_amount}
            detail={`${i.overdue_count} قسط`}
            tone="text-red-700"
          />

          <Metric
            label="المستحق اليوم"
            value={i.due_today_amount}
            detail={`${i.due_today_count} قسط`}
            tone="text-amber-700"
          />

          <Metric
            label="القادم خلال 30 يوماً"
            value={i.upcoming_amount}
            detail={`${i.upcoming_count} قسط`}
            tone="text-blue-700"
          />

          <Metric
            label="إجمالي الأقساط المتبقية"
            value={i.total_remaining}
          />

          <Metric
            label="المحجوز في مسودات السداد"
            value={i.total_reserved}
          />

          <Metric
            label="المتاح للتخصيص للسداد"
            value={i.total_available}
          />
        </div>

        <p className="mt-3 text-sm text-slate-600">
          الأقساط المتبقية تشمل أصل الدين والفوائد والرسوم.
          المبالغ المحجوزة ليست مدفوعات فعلية،
          والمبالغ المتاحة للتخصيص لا تعني توفر السيولة.
        </p>
      </section>

      <section className="rounded-xl bg-white p-6 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-xl font-bold">
            تنبيهات الاستحقاق
          </h3>

          <Link href="/dashboard/financial/liabilities"
            className="font-medium text-blue-700">
            إدارة الالتزامات
          </Link>
        </div>

        {i.alerts.length === 0 ? (
          <p className="rounded-lg bg-slate-50 p-5 text-slate-600">
            لا توجد أقساط متأخرة أو مستحقة اليوم
            أو خلال الثلاثين يوماً القادمة.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="bg-slate-100">
                <tr>
                  {[
                    "الالتزام", "الدائن", "القسط",
                    "الاستحقاق", "الحالة", "المتبقي",
                    "المحجوز", "المتاح"
                  ].map(label => (
                    <th key={label} className="p-3">{label}</th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {i.alerts.map(alert => (
                  <tr key={alert.installment_id}
                    className="border-b">

                    <td className="p-3">
                      <Link href={
                        "/dashboard/financial/liabilities?id=" +
                        alert.liability_id
                      } className="font-medium text-blue-700">
                        {alert.liability_name}
                      </Link>
                    </td>

                    <td className="p-3">{alert.creditor_name}</td>
                    <td className="p-3">{alert.installment_no}</td>
                    <td className="p-3">{alert.due_date}</td>

                    <td className="p-3">
                      <span className={`rounded px-2 py-1 ${
                        statusColors[alert.due_status]
                      }`}>
                        {statusLabels[alert.due_status]}
                      </span>

                      {alert.days_overdue > 0 && (
                        <p className="mt-1 text-xs text-red-700">
                          {alert.days_overdue} يوم تأخير
                        </p>
                      )}
                    </td>

                    <td className="p-3">
                      <Amount value={alert.remaining_amount} />
                    </td>
                    <td className="p-3">
                      <Amount value={alert.reserved_amount} />
                    </td>
                    <td className="p-3">
                      <Amount value={alert.available_amount} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {i.alerts_truncated && (
          <p className="mt-4 text-sm text-amber-700">
            يعرض الجدول أول 50 استحقاقاً فقط.
            تشمل الإجماليات جميع الاستحقاقات.
          </p>
        )}
      </section>

    </section>
  );
}
