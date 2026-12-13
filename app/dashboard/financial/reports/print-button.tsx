"use client";

export default function FinancialPrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="rounded-lg bg-blue-700 px-5 py-3 font-bold text-white print:hidden"
    >
      طباعة التقارير
    </button>
  );
}
