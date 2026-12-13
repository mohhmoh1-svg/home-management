import IncomeExpenseForm from "./income-expense-form";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  requireHouseholdFinancialAccess
} from "../../../lib/household-financial-access";
import {
  listHouseholdIncomeExpense,
  listHouseholdIncomeExpenseDraftDetails,
  type IncomeExpenseDraftDetails,
  type IncomeExpenseType,
  type IncomeExpenseEntry
} from "../../../lib/household-financial-income-expense";

const statusLabels: Record<string, string> = {
  draft: "مسودة",
  posted: "مرحل",
  cancelled: "ملغى",
};

export type IncomeExpenseFilters = {
  q?: string;
  category?: string;
  status?: string;
  from?: string;
  to?: string;
};

function normalize(value: string) {
  return value.normalize("NFKC")
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/[٠-٩]/g, digit =>
      String(digit.charCodeAt(0) - 1632)
    )
    .trim();
}

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
}

function sumAmounts(entries: IncomeExpenseEntry[]) {
  let total = BigInt(0);

  for (const entry of entries) {
    if (!/^-?\d+(\.\d{1,3})?$/.test(entry.amount)) {
      throw new Error("Invalid financial amount");
    }

    const negative = entry.amount.startsWith("-");
    const [whole, fraction = ""] =
      entry.amount.replace(/^-/, "").split(".");

    const fils = BigInt(whole) * BigInt(1000) +
      BigInt(fraction.padEnd(3, "0"));

    total += negative ? -fils : fils;
  }

  const negative = total < BigInt(0);
  const absolute = negative ? -total : total;

  return (negative ? "-" : "") +
    (absolute / BigInt(1000)).toString() + "." +
    (absolute % BigInt(1000)).toString().padStart(3, "0");
}

export default async function IncomeExpenseView({
  type,
  result,
  filters = {}
}: {
  type: IncomeExpenseType;
  result?: string;
  filters?: IncomeExpenseFilters;
}) {
  try {
    await requireHouseholdFinancialAccess();
  } catch {
    redirect("/dashboard");
  }

  const title =
    type === "income" ? "الإيرادات" : "المصروفات";

  let entries: IncomeExpenseEntry[] = [];
  let loaded = false;

  try {
    entries = await listHouseholdIncomeExpense(type);
    loaded = true;
  } catch {
    loaded = false;
  }

  let draftDetails: IncomeExpenseDraftDetails[] = [];
  let detailsLoaded = false;

  if (loaded) {
    try {
      draftDetails = await listHouseholdIncomeExpenseDraftDetails(type);
      detailsLoaded = true;
    } catch {
      detailsLoaded = false;
    }
  }

  const drafts = entries.flatMap(entry => {
    const detail = draftDetails.find(
      item => item.transaction_id === entry.id
    );

    return entry.status === "draft" &&
      !entry.is_reversed &&
      detail
      ? [{ ...entry, ...detail }]
      : [];
  });

  const categories = [...new Set(
    entries.flatMap(entry =>
      entry.category_name ? [entry.category_name] : []
    )
  )].sort((a, b) => a.localeCompare(b, "ar"));

  const q = typeof filters.q === "string"
    ? filters.q.slice(0, 200) : "";

  const category = typeof filters.category === "string" &&
    categories.includes(filters.category)
      ? filters.category : "";

  const status = typeof filters.status === "string" &&
    ["draft", "posted", "cancelled", "reversed"].includes(filters.status)
      ? filters.status : "";

  const from = typeof filters.from === "string" &&
    validDate(filters.from) ? filters.from : "";

  const to = typeof filters.to === "string" &&
    validDate(filters.to) ? filters.to : "";

  const invalidRange = Boolean(from && to && from > to);

  const filteredEntries = entries.filter(entry => {
    if (invalidRange) return false;

    const searchable = normalize([
      entry.transaction_no,
      entry.description,
      entry.reference_no ?? "",
      entry.account_code,
      entry.account_name,
      entry.category_name ?? "",
    ].join(" "));

    const entryStatus = entry.is_reversed
      ? "reversed" : entry.status;

    return (!q || searchable.includes(normalize(q))) &&
      (!category || entry.category_name === category) &&
      (!status || entryStatus === status) &&
      (!from || entry.transaction_date >= from) &&
      (!to || entry.transaction_date <= to);
  });

  const filteredTotal = sumAmounts(filteredEntries);

  const postedTotal = sumAmounts(
    filteredEntries.filter(
      entry => entry.status === "posted" && !entry.is_reversed
    )
  );

  const pagePath = type === "income"
    ? "/dashboard/financial/income"
    : "/dashboard/financial/expenses";

  const summary = [
    {
      label: "إجمالي البنود",
      value: entries.length,
    },
    {
      label: "المسودات",
      value: entries.filter(
        e => e.status === "draft"
      ).length,
    },
    {
      label: "المرحلة غير المعكوسة",
      value: entries.filter(
        e => e.status === "posted" && !e.is_reversed
      ).length,
    },
    {
      label: "البنود المعكوسة",
      value: entries.filter(
        e => e.is_reversed
      ).length,
    },
    {
      label: "البنود الملغاة",
      value: entries.filter(
        e => e.status === "cancelled"
      ).length,
    },
  ];

  return (
    <main dir="rtl" className="min-h-screen bg-slate-100 p-8 text-slate-900">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold">
          إدارة {title}
        </h1>

        <Link
          href="/dashboard/financial"
          className="rounded-lg bg-slate-700 px-5 py-3 text-white"
        >
          العودة إلى الإدارة المالية
        </Link>
      </header>

      <div className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-900">
        الترحيل والإلغاء والعكس المالي غير متاحة حاليًا.
      </div>

      {loaded && <IncomeExpenseForm type={type} result={result} />}

       {loaded && !detailsLoaded && (
         <p className="mb-6 rounded-xl bg-red-100 p-4 text-red-800">
           تعذر تحميل بيانات تعديل المسودات.
         </p>
       )}

       {loaded && detailsLoaded && (
         <section className="mb-6 rounded-xl bg-white p-6 shadow">
           <h2 className="mb-4 text-xl font-bold">
             تعديل المسودات المالية
           </h2>

           {drafts.length === 0 ? (
             <p className="text-slate-500">
               لا توجد مسودات متاحة للتعديل.
             </p>
           ) : drafts.map(draft => (
             <details
               key={draft.transaction_id}
               className="mb-3 rounded-lg border p-4"
             >
               <summary className="cursor-pointer font-bold text-blue-800">
                 تعديل: {draft.transaction_no} - {draft.amount} د.ب
               </summary>

               <IncomeExpenseForm
                 type={type}
                 draft={draft}
               />
             </details>
           ))}
         </section>
       )}

      {!loaded ? (
        <p className="rounded-xl bg-white p-6 font-bold text-red-700">
          تعذر تحميل {title}.
        </p>
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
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

          <section className="mb-6 rounded-xl bg-white p-6 shadow">
            <h2 className="mb-4 text-xl font-bold">
              البحث وتصفية الحركات
            </h2>

            <form method="get" action={pagePath}
              className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">

              <label className="grid gap-2">
                البحث
                <input
                  name="q"
                  defaultValue={q}
                  maxLength={200}
                  placeholder="البيان أو رقم الحركة أو المرجع"
                  className="rounded-lg border p-3"
                />
              </label>

              <label className="grid gap-2">
                التصنيف
                <select name="category" defaultValue={category}
                  className="rounded-lg border p-3">
                  <option value="">جميع التصنيفات</option>
                  {categories.map(item => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </label>

              <label className="grid gap-2">
                الحالة
                <select name="status" defaultValue={status}
                  className="rounded-lg border p-3">
                  <option value="">جميع الحالات</option>
                  <option value="draft">مسودة</option>
                  <option value="posted">مرحل غير معكوس</option>
                  <option value="cancelled">ملغى</option>
                  <option value="reversed">معكوس</option>
                </select>
              </label>

              <label className="grid gap-2">
                من تاريخ
                <input type="date" name="from" defaultValue={from}
                  className="rounded-lg border p-3" />
              </label>

              <label className="grid gap-2">
                إلى تاريخ
                <input type="date" name="to" defaultValue={to}
                  className="rounded-lg border p-3" />
              </label>

              <div className="flex flex-wrap items-end gap-3">
                <button type="submit"
                  className="rounded-lg bg-blue-700 px-5 py-3 font-bold text-white">
                  تطبيق التصفية
                </button>

                <Link href={pagePath}
                  className="rounded-lg bg-slate-200 px-5 py-3">
                  إعادة ضبط
                </Link>
              </div>
            </form>

            {invalidRange && (
              <p className="mt-4 rounded-lg bg-red-100 p-3 text-red-800">
                تاريخ البداية يجب ألا يتجاوز تاريخ النهاية.
              </p>
            )}

            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              <div className="rounded-lg bg-slate-100 p-4">
                <p>عدد البنود المطابقة</p>
                <p className="mt-2 text-xl font-bold">
                  {filteredEntries.length} من {entries.length}
                </p>
              </div>

              <div className="rounded-lg bg-slate-100 p-4">
                <p>إجمالي البنود المطابقة</p>
                <p className="mt-2 text-xl font-bold tabular-nums">
                  {filteredTotal} د.ب
                </p>
              </div>

              <div className="rounded-lg bg-slate-100 p-4">
                <p>المرحلة غير المعكوسة ضمن النتائج</p>
                <p className="mt-2 text-xl font-bold tabular-nums">
                  {postedTotal} د.ب
                </p>
              </div>
            </div>

            <p className="mt-4 text-sm text-slate-500">
              إجمالي النتائج قد يشمل المسودات والبنود الملغاة والمعكوسة،
              ولا يمثل الرصيد المحاسبي الفعلي.
            </p>
          </section>

          <div className="overflow-x-auto rounded-xl bg-white shadow">
            <table className="w-full text-right">
              <thead className="bg-slate-800 text-white">
                <tr>
                  {[
                    "رقم الحركة",
                    "التاريخ",
                    "الفترة المالية",
                    "الحساب",
                    "التصنيف",
                    "المبلغ (د.ب)",
                    "البيان",
                    "الرقم المرجعي",
                    "الحالة",
                  ].map(label => (
                    <th key={label} className="whitespace-nowrap p-4">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {filteredEntries.map(entry => (
                  <tr
                    key={entry.entry_id}
                    className="border-b hover:bg-slate-50"
                  >
                    <td className="p-4 text-xs">
                      {entry.transaction_no}
                    </td>
                    <td className="p-4">
                      {entry.transaction_date}
                    </td>
                    <td className="p-4">
                      {entry.period_name}
                    </td>
                    <td className="p-4 font-bold">
                      {entry.account_code} - {entry.account_name}
                    </td>
                    <td className="p-4">
                      {entry.category_name ?? "—"}
                    </td>
                    <td className="p-4 font-bold">
                      {entry.amount}
                    </td>
                    <td className="p-4">
                      {entry.description}
                    </td>
                    <td className="p-4">
                      {entry.reference_no ?? "—"}
                    </td>
                    <td className="p-4 font-bold">
                      {entry.is_reversed
                        ? "معكوس"
                        : statusLabels[entry.status] ?? entry.status}
                    </td>
                  </tr>
                ))}

                {filteredEntries.length === 0 && (
                  <tr>
                    <td colSpan={9} className="p-10 text-center text-slate-500">
                      {entries.length === 0
      ? `لا توجد بنود ${title} مسجلة حتى الآن.`
      : "لا توجد بنود مطابقة لمعايير البحث."}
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
