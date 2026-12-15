import Link from "next/link";
import { redirect } from "next/navigation";
import { requireHouseholdFinancialAccess } from "../../../../lib/household-financial-access";
import { getHouseholdDashboardSummary } from "../../../../lib/household-financial-dashboard";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export default async function BudgetPage() {
  try { await requireHouseholdFinancialAccess(); } catch { redirect("/dashboard"); }
  const data = await getHouseholdDashboardSummary().catch(() => null);
  return <main dir="rtl" className="min-h-screen bg-slate-100 p-6 text-slate-900">
    <Link href="/dashboard/financial" className="text-blue-700">العودة إلى الإدارة المالية</Link>
    <h1 className="my-6 text-3xl font-bold">الميزانية والتخطيط المالي</h1>
    <section className="rounded-xl bg-white p-6 shadow-sm">
      <p>السيولة الفعلية المسجلة (د.ب)</p>
      <p className="my-3 text-2xl font-bold">{data?.financial.total_liquidity ?? "غير متاح"}</p>
      <p className="text-sm text-slate-600">حتى تاريخ {data?.financial.as_of_date ?? "غير متاح"}</p>
    </section>
    <section className="mt-6 rounded-xl border border-amber-300 bg-amber-50 p-6">
      <h2 className="font-bold">الميزانية قيد الإعداد</h2>
      <p>إدارة القوالب والميزانيات والمطابقة والتوقعات غير متاحة حتى اكتمال الربط والاختبار والتفعيل.</p>
    </section>
  </main>;
}