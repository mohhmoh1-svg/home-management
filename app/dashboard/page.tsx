import { readOAuthSession } from "../../lib/oauth-session";
import { createClient } from "../../lib/supabase-server";
import { redirect } from "next/navigation";
import { logout } from "../actions";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const oauthSession = await readOAuthSession();

  let user;
  let access;
  let error = null;

  if (oauthSession) {
    user = oauthSession.user;
    access = oauthSession.access;
  } else {
    const supabase = await createClient();
    const auth = await supabase.auth.getUser();

    if (auth.error || !auth.data.user) {
      redirect("/login");
    }

    user = auth.data.user;

    const result = await supabase.rpc(
      "get_my_system_access"
    );

    access = result.data;
    error = result.error;
  }

  if (
    error ||
    !access?.success ||
    access.user_id !== user.id ||
    access.general_manager !== true
  ) {
    return (
      <main dir="rtl" className="p-10 text-center">
        <h1 className="text-2xl font-bold text-red-600">
          غير مصرح لك بالدخول إلى نظام المنزل
        </h1>

        <form action={logout} className="mt-6">
          <button className="bg-red-700 text-white rounded-lg px-5 py-3">
            تسجيل الخروج
          </button>
        </form>
      </main>
    );
  }

  const sections = [
    { title: "إدارة الإيرادات", href: "/dashboard/financial/income", description: "تسجيل الإيرادات والمقبوضات" },
    { title: "إدارة المصروفات", href: "/dashboard/financial/expenses", description: "تسجيل المصروفات والمدفوعات" },
    { title: "الميزانية المنزلية", href: "/dashboard/financial/budget", description: "الميزانية والتخطيط المالي" },
    { title: "الالتزامات المالية", href: "/dashboard/financial/liabilities", description: "القروض والديون والأقساط" },
    { title: "الادخار المخطط", href: "/dashboard/financial/budget", description: "تخطيط الادخار ضمن الميزانية" },
    { title: "التقارير المالية", href: "/dashboard/financial/reports", description: "التقارير والمراجعة المالية" },
  ];

  return (
    <main
      dir="rtl"
      className="min-h-screen bg-slate-100 p-8 text-slate-900"
    >
      <header className="flex flex-wrap justify-between items-center gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-bold mb-3">
            لوحة إدارة المنزل
          </h1>

          <p className="text-green-700 font-bold">
  الصلاحية: المدير العام
</p>
        </div>

          <a
            href="https://management-portal-zeta.vercel.app/auth/start"
            className="rounded-lg bg-blue-700 px-4 py-3 text-white hover:bg-blue-600"
          >
            العودة إلى الإدارة المركزية
          </a>

        <form action={logout}>
          <button className="bg-red-700 text-white rounded-lg px-5 py-3">
            تسجيل الخروج
          </button>
        </form>
      </header>

      <div className="mb-8">
        <a
          href="/dashboard/financial"
          className="block rounded-xl bg-blue-800 p-6 text-white shadow hover:bg-blue-700"
        >
          <h2 className="text-xl font-bold">
            الإدارة المالية
          </h2>
          <p className="mt-2 text-blue-100">
            الجاهزية المالية والحسابات والفترات المالية
          </p>
        </a>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        {sections.map((section) => (
          <a
            key={section.title}
            href={section.href}
            className="block bg-white rounded-xl shadow p-6 hover:bg-blue-50"
          >
            <h2 className="text-xl font-bold mb-4 text-blue-800">
              {section.title}
            </h2>
            <p className="text-slate-600">
              {section.description}
            </p>
            <p className="mt-4 text-blue-700 text-sm">
              فتح القسم
            </p>
          </a>
        ))}
      </div>
    </main>
  );
}
