import Link from "next/link";
import FinancialDashboardSummary from "./dashboard-summary";
import { redirect } from "next/navigation";
import {
  requireHouseholdFinancialAccess
} from "../../../lib/household-financial-access";
import {
  getHouseholdFinancialReadiness
} from "../../../lib/household-financial-service";
import {
  getHouseholdActivationStatus
} from "../../../lib/household-financial-activation";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const groups = [
  {
    title: "الإعدادات المالية",
    sections: [
      ["budget", "الميزانية", "التخطيط الشهري والسنوي والسيولة"],
      ["accounts", "الحسابات المالية", "إدارة دليل الحسابات"],
      ["periods", "الفترات المالية", "إدارة السنوات والفترات المحاسبية"],
      ["opening-balances", "الأرصدة الافتتاحية", "إعداد أرصدة بدء التشغيل"],
    ],
  },
  {
    title: "العمليات المالية",
    sections: [
      ["income", "الإيرادات", "إدارة الإيرادات والمقبوضات"],
      ["expenses", "المصروفات", "إدارة المصروفات والمدفوعات"],
      ["transfers", "التحويلات المالية", "التحويل بين الحسابات"],
      ["liabilities", "الالتزامات المالية", "إدارة الديون والقروض والأقساط"],
      ["adjustments", "التسويات المالية", "إدارة التسويات المحاسبية"],
    ],
  },
  {
    title: "المراجعة والتقارير",
    sections: [
      ["transactions", "الحركات المالية", "مراجعة الحركات والترحيل والإلغاء والعكس"],
      ["reports", "التقارير المالية", "التقارير المحاسبية وميزان المراجعة"],
      ["account-statement", "كشف الحساب", "الأرصدة والحركات التفصيلية للحسابات"],
      ["audit", "سجل التدقيق المالي", "مراجعة العمليات والتغييرات التاريخية"],
    ],
  },
];

export default async function FinancialPage() {
  try {
    await requireHouseholdFinancialAccess();
  } catch {
    redirect("/dashboard");
  }

  const [readiness, activation] = await Promise.all([
    getHouseholdFinancialReadiness().catch(() => null),
    getHouseholdActivationStatus().catch(() => null),
  ]);

  const ready = readiness !== null && activation !== null;

  const enabled =
    ready &&
    readiness.readiness.financial_execution_enabled === true &&
    activation.financial_execution_enabled === true;

  const approved =
    activation?.opening_balances_approved === true;

  const posted =
    activation?.opening_posting_completed === true;

  const dateReached =
    activation?.activation_date_reached === true;

  const operational =
    ready && enabled && approved && posted && dateReached;

  const status = !ready
    ? "تعذر التحقق من الجاهزية"
    : !dateReached
      ? "بانتظار تاريخ بدء التشغيل"
      : !approved
        ? "بانتظار اعتماد الأرصدة"
        : !enabled
          ? "التنفيذ المالي مغلق"
          : !posted
            ? "بانتظار ترحيل الأرصدة الافتتاحية"
            : "النظام المالي قيد التشغيل";

  const stages = [
    ["حلول تاريخ التشغيل", dateReached],
    ["اعتماد الأرصدة الافتتاحية", approved],
    ["تفعيل التنفيذ المالي", enabled],
    ["ترحيل الأرصدة الافتتاحية", posted],
  ] as const;

  const cards = [
    ["الجاهزية التقنية", ready ? "جاهز" : "غير متاح"],
    ["العملة المعتمدة", "الدينار البحريني (BHD)"],
    ["الدقة المالية", "3 منازل عشرية"],
    ["التنفيذ المالي", !ready ? "تعذر التحقق" : enabled ? "مفعل" : "مغلق"],
  ];

  return (
    <main
      dir="rtl"
      className="min-h-screen bg-slate-100 p-4 text-slate-900 md:p-8"
    >
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">
            الإدارة المالية للمنزل
          </h1>
          <p className="mt-2 text-slate-600">
            الصلاحية: المدير العام
          </p>
        </div>

        <Link
          href="/dashboard"
          className="rounded-lg bg-slate-700 px-5 py-3 text-white"
        >
          العودة إلى لوحة التحكم
        </Link>
      </header>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map(([label, value]) => (
          <section key={label} className="rounded-xl bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">{label}</p>
            <p className="mt-2 text-lg font-bold">{value}</p>
          </section>
        ))}
      </div>

      <section className={`mb-8 rounded-xl border p-6 ${
        operational
          ? "border-green-300 bg-green-50"
          : ready
            ? "border-amber-300 bg-amber-50"
            : "border-red-300 bg-red-50"
      }`}>
        <p className="text-sm text-slate-600">الحالة التشغيلية</p>
        <h2 className="mt-2 text-2xl font-bold">{status}</h2>

        <p className="mt-2 text-sm">
          تاريخ السماح بالتفعيل:{" "}
          {activation?.activation_allowed_from ?? "غير متاح"}
        </p>

        <div className="my-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {stages.map(([label, complete]) => (
            <div key={label} className="rounded-lg bg-white p-4">
              <p className="text-sm">{label}</p>
              <p className={`mt-2 font-bold ${
                ready && complete ? "text-green-700" : "text-slate-500"
              }`}>
                {!ready ? "غير متاح" : complete ? "مكتمل" : "غير مكتمل"}
              </p>
            </div>
          ))}
        </div>

        <Link
          href="/dashboard/financial/activation"
          className="inline-block rounded-lg bg-blue-700 px-5 py-3 font-bold text-white hover:bg-blue-800"
        >
          اعتماد الأرصدة والتحكم بالتنفيذ المالي
        </Link>

        <p className="mt-4 text-sm text-slate-600">
          تخضع جميع العمليات للصلاحيات المستقلة والحماية المحاسبية.
        </p>
      </section>

      <FinancialDashboardSummary />

      {groups.map((group) => (
        <section key={group.title} className="mb-8">
          <h2 className="mb-4 text-xl font-bold">{group.title}</h2>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {group.sections.map(([path, title, description]) => (
              <Link
                key={path}
                href={`/dashboard/financial/${path}`}
                className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-blue-400 hover:shadow-md"
              >
                <h3 className="text-lg font-bold text-blue-700">
                  {title}
                </h3>
                <p className="mt-2 text-sm text-slate-600">
                  {description}
                </p>
                <p className="mt-4 text-sm font-medium text-blue-600">
                  فتح القسم
                </p>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </main>
  );
}
