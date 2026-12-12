import Link from "next/link";
import { redirect } from "next/navigation";
import {
  requireHouseholdFinancialAccess
} from "../../../lib/household-financial-access";
import {
  getHouseholdFinancialReadiness
} from "../../../lib/household-financial-service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export default async function FinancialPage() {
  try {
    await requireHouseholdFinancialAccess();
  } catch {
    redirect("/dashboard");
  }

  let ready = false;
  let executionLocked = false;

  try {
    const { readiness } =
      await getHouseholdFinancialReadiness();

    executionLocked =
      readiness.financial_execution_enabled === false;

    ready = true;
  } catch {
    ready = false;
  }

  const sections = [
    "الحسابات المالية",
    "الفترات المالية",
    "الأرصدة الافتتاحية",
    "الإيرادات",
    "المصروفات",
    "التحويلات المالية",
    "الالتزامات المالية",
    "التسويات المالية",
    "الحركات المالية",
    "التقارير المالية",
  ];

  return (
    <main
      dir="rtl"
      className="min-h-screen bg-slate-100 p-8 text-slate-900"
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

      <div className="mb-8 grid gap-4 md:grid-cols-4">
        <section className="rounded-xl bg-white p-5 shadow">
          <p className="text-slate-500">الجاهزية المالية</p>
          <p className={`mt-2 font-bold ${ready ? "text-green-700" : "text-red-700"}`}>
            {ready ? "جاهز" : "غير متاح"}
          </p>
        </section>

        <section className="rounded-xl bg-white p-5 shadow">
          <p className="text-slate-500">العملة المعتمدة</p>
          <p className="mt-2 font-bold">
            الدينار البحريني (BHD)
          </p>
        </section>

        <section className="rounded-xl bg-white p-5 shadow">
          <p className="text-slate-500">الدقة المالية</p>
          <p className="mt-2 font-bold">3 منازل عشرية</p>
        </section>

        <section className="rounded-xl bg-white p-5 shadow">
          <p className="text-slate-500">التنفيذ المالي</p>
          <p className={`mt-2 font-bold ${ready && !executionLocked ? "text-green-700" : "text-red-700"}`}>
            {!ready ? "تعذر التحقق" : executionLocked ? "مغلق" : "مفعل في قاعدة البيانات"}
          </p>
        </section>
      </div>

      <div className="mb-8 rounded-xl border border-amber-300 bg-amber-50 p-5 text-amber-900">
        {!ready
          ? "تعذر التحقق من الجاهزية المالية."
          : executionLocked
            ? "إدارة المسودات متاحة وفق الصلاحيات. التنفيذ المالي مغلق."
            : "التنفيذ المالي مفعل في قاعدة البيانات، وتخضع كل عملية لشروط التفعيل والصلاحيات المستقلة."}
      </div>

      <div className="mb-6 rounded-xl bg-white p-6 shadow">
  <Link
    href="/dashboard/financial/activation"
    className="text-xl font-bold text-blue-700 hover:underline"
  >
    اعتماد الأرصدة والتحكم بالتنفيذ المالي
  </Link>
  <p className="mt-2 text-slate-600">
    الاعتماد الجماعي والتفعيل والإيقاف الطارئ
  </p>
</div>

<div className="grid gap-6 md:grid-cols-3">
        {sections.map((section) => (
          <section
            key={section}
            className="rounded-xl bg-white p-6 shadow"
          >
            <h2 className="mb-3 text-xl font-bold">
              {section === "الحسابات المالية" ? (
                <Link
                  href="/dashboard/financial/accounts"
                  className="text-blue-700 hover:underline"
                >
                  {section}
                </Link>
              ) : section === "الفترات المالية" ? (
                <Link
                  href="/dashboard/financial/periods"
                  className="text-blue-700 hover:underline"
                >
                  {section}
                </Link>
              ) : section === "الأرصدة الافتتاحية" ? (
                <Link
                  href="/dashboard/financial/opening-balances"
                  className="text-blue-700 hover:underline"
                >
                  {section}
                </Link>
              ) : section === "الإيرادات" ? (
                <Link
                  href="/dashboard/financial/income"
                  className="text-blue-700 hover:underline"
                >
                  {section}
                </Link>
              ) : section === "المصروفات" ? (
                <Link
                  href="/dashboard/financial/expenses"
                  className="text-blue-700 hover:underline"
                >
                  {section}
                </Link>
              ) : section === "التحويلات المالية" ? (
                <Link
                  href="/dashboard/financial/transfers"
                  className="text-blue-700 hover:underline"
                >
                  {section}
                </Link>
              ) : section === "الالتزامات المالية" ? (
                <Link
                  href="/dashboard/financial/liabilities"
                  className="text-blue-700 hover:underline"
                >
                  {section}
                </Link>
              ) : section === "التسويات المالية" ? (
                <Link
                  href="/dashboard/financial/adjustments"
                  className="text-blue-700 hover:underline"
                >
                  {section}
                </Link>
              ) : section === "الحركات المالية" ? (
                <Link
                  href="/dashboard/financial/transactions"
                  className="text-blue-700 hover:underline"
                >
                  {section}
                </Link>
              ) : section === "التقارير المالية" ? (
                <Link
                  href="/dashboard/financial/reports"
                  className="text-blue-700 hover:underline"
                >
                  {section}
                </Link>
              ) : section}
            </h2>
            <p className="text-slate-500">
              {section === "الحسابات المالية"
                ? "عرض الحسابات المسجلة"
                : section === "الفترات المالية"
                  ? "عرض الفترات المسجلة"
                  : section === "الأرصدة الافتتاحية"
                  ? "عرض الأرصدة الافتتاحية المسجلة"
                  : section === "الإيرادات"
                  ? "عرض الإيرادات المسجلة"
                  : section === "المصروفات"
                  ? "عرض المصروفات المسجلة"
                  : section === "الحركات المالية"
                  ? "عرض الحركات المالية المسجلة"
                   : section === "التحويلات المالية"
                   ? "إدارة التحويلات بين الحسابات"
                  : section === "التقارير المالية"
                  ? "عرض التقارير وميزان المراجعة"
                  : section === "الالتزامات المالية"
                   ? "إدارة الديون والقروض والأقساط"
                   : section === "التسويات المالية"
                    ? "إدارة مسودات التسويات المحاسبية"
                    : "قيد التجهيز"}
            </p>
          </section>
        ))}
      </div>
    </main>
  );
}
