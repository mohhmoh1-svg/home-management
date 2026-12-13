"use client";

export default function StatementPrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="rounded-lg bg-slate-700 px-5 py-3 text-white"
    >
      طباعة كشف الحساب
    </button>
  );
}
