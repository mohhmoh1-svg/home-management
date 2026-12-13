import Link from "next/link";

export type FinancialFilters = {
  q?: string;
  status?: string;
  from?: string;
  to?: string;
  balance?: string;
};

type FilterableMovement = {
  transaction_no: string;
  transaction_date: string;
  description: string;
  reference_no?: string | null;
  status: string;
  is_reversed: boolean;
  is_balanced: boolean | null;
};

function normalize(value: string) {
  return value.normalize("NFKC")
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/[٠-٩]/g, digit =>
      String(digit.charCodeAt(0) - 1632))
    .trim();
}

function validDate(value: unknown): value is string {
  if (typeof value !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const date = new Date(value + "T00:00:00Z");

  return Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
}

export function filterMovements<T extends FilterableMovement>(
  rows: T[],
  params: FinancialFilters,
  extra: (row: T) => string = () => ""
) {
  const q = typeof params.q === "string"
    ? params.q.slice(0, 200) : "";

  const status = typeof params.status === "string" &&
    ["draft", "posted", "cancelled", "reversed"].includes(params.status)
      ? params.status : "";

  const balance = typeof params.balance === "string" &&
    ["balanced", "unbalanced"].includes(params.balance)
      ? params.balance : "";

  const from = validDate(params.from) ? params.from : "";
  const to = validDate(params.to) ? params.to : "";

  const invalidRange = Boolean(from && to && from > to);
  const search = normalize(q);

  const filtered = rows.filter(row => {
    if (invalidRange) return false;

    const text = normalize([
      row.transaction_no,
      row.description,
      row.reference_no ?? "",
      extra(row)
    ].join(" "));

    const rowStatus = row.is_reversed
      ? "reversed" : row.status;

    return (!search || text.includes(search)) &&
      (!status || rowStatus === status) &&
      (!from || row.transaction_date >= from) &&
      (!to || row.transaction_date <= to) &&
      (!balance ||
        (balance === "balanced" && row.is_balanced === true) ||
        (balance === "unbalanced" && row.is_balanced !== true));
  });

  return {
    filtered, q, status, balance, from, to, invalidRange
  };
}

export function sumFinancialAmounts(
  amounts: (string | null | undefined)[]
) {
  let total = BigInt(0);

  for (const value of amounts) {
    if (value == null ||
        !/^-?\d+(\.\d{1,3})?$/.test(value)) {
      return "غير متاح";
    }

    const negative = value.startsWith("-");
    const [whole, fraction = ""] =
      value.replace(/^-/, "").split(".");

    const amount = BigInt(whole) * BigInt(1000) +
      BigInt(fraction.padEnd(3, "0"));

    total += negative ? -amount : amount;
  }

  const negative = total < BigInt(0);
  const absolute = negative ? -total : total;

  return (negative ? "-" : "") +
    (absolute / BigInt(1000)).toString() + "." +
    (absolute % BigInt(1000)).toString().padStart(3, "0");
}

export function FinancialFilterPanel({
  path,
  filters,
  count,
  totalCount,
  totals
}: {
  path: string;
  filters: ReturnType<typeof filterMovements>;
  count: number;
  totalCount: number;
  totals: { label: string; value: string }[];
}) {
  const field = "mt-2 w-full rounded-lg border p-3";

  return (
    <div className="mb-6 space-y-4">
      <h3 className="font-bold">البحث وتصفية الحركات</h3>

      <form method="get" action={path}
        className="grid gap-4 md:grid-cols-3">

        <label>البحث
          <input name="q" className={field}
            defaultValue={filters.q}
            maxLength={200}
            placeholder="رقم الحركة أو البيان أو الحساب" />
        </label>

        <label>الحالة
          <select name="status" className={field}
            defaultValue={filters.status}>
            <option value="">جميع الحالات</option>
            <option value="draft">مسودة</option>
            <option value="posted">مرحلة غير معكوسة</option>
            <option value="cancelled">ملغاة</option>
            <option value="reversed">معكوسة</option>
          </select>
        </label>

        <label>التوازن
          <select name="balance" className={field}
            defaultValue={filters.balance}>
            <option value="">الجميع</option>
            <option value="balanced">متوازنة</option>
            <option value="unbalanced">غير متوازنة</option>
          </select>
        </label>

        <label>من تاريخ
          <input type="date" name="from"
            className={field} defaultValue={filters.from} />
        </label>

        <label>إلى تاريخ
          <input type="date" name="to"
            className={field} defaultValue={filters.to} />
        </label>

        <div className="flex flex-wrap items-end gap-3">
          <button type="submit"
            className="rounded-lg bg-blue-700 px-5 py-3 text-white">
            تطبيق التصفية
          </button>

          <Link href={path}
            className="rounded-lg bg-slate-200 px-5 py-3">
            إعادة ضبط
          </Link>
        </div>
      </form>

      {filters.invalidRange && (
        <p className="rounded-lg bg-red-100 p-3 text-red-800">
          تاريخ البداية يجب ألا يتجاوز تاريخ النهاية.
        </p>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        {[
          { label: "الحركات المطابقة",
            value: `${count} من ${totalCount}` },
          ...totals
        ].map(item => (
          <div key={item.label}
            className="rounded-lg bg-slate-100 p-4">
            <p>{item.label}</p>
            <p className="mt-2 text-xl font-bold tabular-nums">
              {item.value}
            </p>
          </div>
        ))}
      </div>

      <p className="text-sm text-slate-500">
        الإجماليات تخص نتائج البحث وقد تشمل المسودات
        والحركات الملغاة والمعكوسة، ولا تمثل الرصيد المحاسبي الفعلي.
      </p>
    </div>
  );
}
