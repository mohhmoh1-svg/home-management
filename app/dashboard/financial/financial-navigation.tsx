"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const sections = [
  ["", "الرئيسية المالية"],
  ["accounts", "الحسابات"],
  ["account-statement", "كشف الحساب"],
  ["periods", "الفترات"],
  ["opening-balances", "الأرصدة الافتتاحية"],
  ["income", "الإيرادات"],
  ["expenses", "المصروفات"],
  ["transfers", "التحويلات"],
  ["liabilities", "الالتزامات"],
  ["adjustments", "التسويات"],
  ["transactions", "الحركات"],
  ["reports", "التقارير"],
  ["audit", "سجل التدقيق"],
  ["activation", "الاعتماد والتفعيل"],
];

export default function FinancialNavigation() {
  const pathname = usePathname();

  return (
    <nav
      dir="rtl"
      aria-label="التنقل المالي"
      className="border-b border-slate-700 bg-slate-900 px-4 py-3"
    >
      <div className="flex flex-wrap items-center gap-2">
        {sections.map(([path, title]) => {
          const href = path
            ? `/dashboard/financial/${path}`
            : "/dashboard/financial";

          const active = pathname === href;

          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
                active
                  ? "bg-blue-600 text-white"
                  : "text-slate-200 hover:bg-slate-700"
              }`}
            >
              {title}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
