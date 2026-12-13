import Link from "next/link";
import {
  listHouseholdFinancialAudit,
  getHouseholdFinancialAuditDetail,
  type AuditFilters
} from "../../../../lib/household-financial-audit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const actionLabels: Record<string, string> = {
  chart_of_accounts_initialized: "تهيئة دليل الحسابات",
  financial_account_created: "إنشاء حساب مالي",
  financial_category_created: "إنشاء تصنيف مالي",
  financial_period_created: "إنشاء فترة مالية",
  opening_balance_created: "إنشاء رصيد افتتاحي",
  opening_balance_draft_adjusted: "تعديل رصيد افتتاحي",
  opening_balance_draft_cancelled: "إلغاء رصيد افتتاحي",
  opening_liability_draft_cancelled: "إلغاء التزام افتتاحي",
  opening_balances_approved: "اعتماد الأرصدة الافتتاحية",
  transaction_posted: "ترحيل معاملة",
  transaction_cancelled: "إلغاء معاملة",
  financial_execution_activate: "تفعيل التنفيذ المالي",
  financial_execution_stop: "إيقاف التنفيذ المالي",
  financial_execution_reactivate: "إعادة التفعيل المالي"
};

const entityLabels: Record<string, string> = {
  financial_accounts: "دليل الحسابات",
  financial_account: "حساب مالي",
  financial_category: "تصنيف مالي",
  financial_period: "فترة مالية",
  financial_transaction: "معاملة مالية",
  financial_liability: "التزام مالي"
};

const base = "/dashboard/financial/audit";
const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white p-2";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("ar-BH", {
    timeZone: "Asia/Bahrain",
    dateStyle: "medium",
    timeStyle: "medium"
  }).format(new Date(value));
}

function labelAction(value: string) {
  return actionLabels[value] ?? value;
}

function labelEntity(value: string) {
  return entityLabels[value] ?? value;
}

export default async function AuditPage({
  searchParams
}: {
  searchParams: Promise<
    Record<string, string | string[] | undefined>
  >;
}) {
  const params = await searchParams;

  function read(key: string) {
    return typeof params[key] === "string"
      ? params[key] : "";
  }

  const filters: AuditFilters = {
    from: read("from"),
    to: read("to"),
    action: read("action"),
    entity: read("entity"),
    actor: read("actor").trim(),
    q: read("q").trim(),
    page: Number(read("page") || "1")
  };

  const selected = read("id");

  const [data, detail] = await Promise.all([
    listHouseholdFinancialAudit(filters).catch(() => null),
    selected
      ? getHouseholdFinancialAuditDetail(selected).catch(() => null)
      : Promise.resolve(null)
  ]);

  function href(page: number, id?: string) {
    const query = new URLSearchParams();

    for (const [key, value] of Object.entries(filters)) {
      if (key !== "page" && value) {
        query.set(key, String(value));
      }
    }

    query.set("page", String(page));
    if (id) query.set("id", id);

    return `${base}?${query.toString()}`;
  }

  return (
    <main dir="rtl"
      className="min-h-screen bg-slate-100 p-4 text-slate-900 md:p-8">

      <header className="mb-6">
        <h1 className="text-3xl font-bold">سجل التدقيق المالي</h1>
        <p className="mt-2 text-slate-600">
          المدير العام — للقراءة فقط — توقيت البحرين
        </p>
      </header>

      <form method="get" action={base}
        className="mb-6 rounded-xl bg-white p-5 shadow-sm">

        <div className="grid gap-4 md:grid-cols-3">
          <label>
            البحث
            <input name="q" defaultValue={filters.q}
              maxLength={200} className={inputClass}
              placeholder="معرف السجل أو رمز العملية" />
          </label>

          <label>
            نوع العملية
            <select name="action" defaultValue={filters.action}
              className={inputClass}>
              <option value="">جميع العمليات</option>
              {(data?.actions ?? []).map(action => (
                <option key={action} value={action}>
                  {labelAction(action)}
                </option>
              ))}
            </select>
          </label>

          <label>
            نوع السجل
            <select name="entity" defaultValue={filters.entity}
              className={inputClass}>
              <option value="">جميع السجلات</option>
              {(data?.entity_types ?? []).map(entity => (
                <option key={entity} value={entity}>
                  {labelEntity(entity)}
                </option>
              ))}
            </select>
          </label>

          <label>
            من تاريخ
            <input type="date" name="from"
              defaultValue={filters.from} className={inputClass} />
          </label>

          <label>
            إلى تاريخ
            <input type="date" name="to"
              defaultValue={filters.to} className={inputClass} />
          </label>

          <label>
            معرف المنفذ
            <input name="actor" dir="ltr"
              defaultValue={filters.actor}
              maxLength={36} className={inputClass} />
          </label>
        </div>

        <div className="mt-4 flex gap-3">
          <button type="submit"
            className="rounded-lg bg-blue-700 px-5 py-2 text-white">
            بحث وتصفية
          </button>
          <Link href={base}
            className="rounded-lg bg-slate-200 px-5 py-2">
            إعادة ضبط
          </Link>
        </div>
      </form>

      {!data ? (
        <p className="rounded-xl bg-red-50 p-5 text-red-800">
          تعذر تحميل سجل التدقيق. تحقق من معايير البحث والصلاحيات.
        </p>
      ) : (
        <section className="rounded-xl bg-white p-5 shadow-sm">

          <div className="mb-4 flex flex-wrap justify-between gap-3">
            <h2 className="text-xl font-bold">
              عدد السجلات: {data.total_records}
            </h2>
            <span>
              الصفحة {data.page} من {Math.max(1, data.total_pages)}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="bg-slate-200">
                <tr>
                  {["التاريخ والوقت", "العملية", "نوع السجل",
                    "معرف المنفذ", "التفاصيل"].map(title => (
                    <th key={title} className="p-3">{title}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.records.map(record => (
                  <tr key={record.id}
                    className="border-b border-slate-200">
                    <td className="p-3">
                      {formatDate(record.created_at)}
                    </td>
                    <td className="p-3">
                      {labelAction(record.action)}
                    </td>
                    <td className="p-3">
                      {labelEntity(record.entity_type)}
                    </td>
                    <td dir="ltr" className="p-3 font-mono text-xs">
                      {record.actor_id}
                    </td>
                    <td className="p-3">
                      <Link
                        href={href(data.page, record.id) + "#audit-detail"}
                        className="font-bold text-blue-700">
                        عرض التفاصيل
                      </Link>
                    </td>
                  </tr>
                ))}

                {data.records.length === 0 && (
                  <tr>
                    <td colSpan={5} className="p-6 text-center">
                      لا توجد سجلات مطابقة.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-5 flex gap-3">
            {data.page > 1 && (
              <Link href={href(data.page - 1)}
                className="rounded-lg bg-slate-200 px-4 py-2">
                السابقة
              </Link>
            )}
            {data.page < data.total_pages && (
              <Link href={href(data.page + 1)}
                className="rounded-lg bg-blue-700 px-4 py-2 text-white">
                التالية
              </Link>
            )}
          </div>
        </section>
      )}

      {selected && (
        <section id="audit-detail"
          className="mt-6 rounded-xl bg-white p-5 shadow-sm">

          <div className="mb-4 flex justify-between gap-3">
            <h2 className="text-xl font-bold">تفاصيل سجل التدقيق</h2>
            <Link href={href(filters.page)}
              className="text-blue-700">إغلاق التفاصيل</Link>
          </div>

          {!detail ? (
            <p className="text-red-700">تعذر تحميل التفاصيل.</p>
          ) : (
            <>
              <dl className="mb-5 grid gap-3 md:grid-cols-2">
                {[
                  ["العملية", labelAction(detail.action)],
                  ["التاريخ", formatDate(detail.created_at)],
                  ["معرف السجل", detail.id],
                  ["معرف المنفذ", detail.actor_id],
                  ["معرف الكيان", detail.entity_id ?? "—"],
                  ["معرف الطلب", detail.request_id ?? "—"]
                ].map(([title, value]) => (
                  <div key={title} className="rounded-lg bg-slate-100 p-3">
                    <dt className="text-sm text-slate-600">{title}</dt>
                    <dd className="mt-1 break-all font-medium">{value}</dd>
                  </div>
                ))}
              </dl>

              <p className="mb-4 rounded-lg bg-amber-50 p-3 text-sm">
                تعرض التفاصيل الحقول المحاسبية المسموح بها فقط.
                النصوص الحرة والأسباب محجوبة احترازياً.
              </p>

              <div className="grid gap-4 lg:grid-cols-2">
                {[
                  ["قبل العملية", detail.old_data],
                  ["بعد العملية", detail.new_data]
                ].map(([title, value], index) => (
                  <div key={index}>
                    <h3 className="mb-2 font-bold">{String(title)}</h3>
                    <pre dir="ltr"
                      className="max-h-[600px] overflow-auto whitespace-pre-wrap break-all rounded-lg bg-slate-100 p-4 text-xs">
                      {value == null
                        ? "—"
                        : JSON.stringify(value, null, 2)}
                    </pre>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      )}
    </main>
  );
}