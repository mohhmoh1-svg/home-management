"use client";

import HouseholdActionDialog, { HouseholdDialogPending } from "../HouseholdActionDialog";



import {
  changeFinancialPeriodStatus
} from "./actions";

type Props = {
  periodId: string;
  periodName: string;
  operation: "close" | "reopen";
  enabled: boolean;
  disabledReason: string;
};

export default function PeriodControlForm({
  periodId,
  periodName,
  operation,
  enabled,
  disabledReason
}: Props) {
  const closing = operation === "close";

  const label = closing
    ? "إغلاق الفترة"
    : "إعادة فتح الفترة";

  if (!enabled) {
    return (
      <div className="grid gap-2">
        <button
          type="button"
          disabled
          className="rounded-lg bg-slate-200 px-4 py-2 text-slate-500"
        >
          {label}
        </button>
        <p className="text-xs text-slate-500">
          {disabledReason}
        </p>
      </div>
    );
  }

  return (
    <HouseholdActionDialog title={label + " — " + periodName} triggerLabel={label} danger={closing}>
      <form
        action={changeFinancialPeriodStatus}
        className="mt-3 grid gap-3"
        onSubmit={event => {
          if (!window.confirm(
            `${label}: ${periodName}؟`
          )) {
            event.preventDefault();
          }
        }}
      >
        <input
          type="hidden"
          name="period_id"
          value={periodId}
        />

        <input
          type="hidden"
          name="operation"
          value={operation}
        />

        <label className="grid gap-2">
          سبب الإجراء
          <textarea
            name="reason"
            required
            minLength={3}
            maxLength={500}
            rows={3}
            className="rounded-lg border p-2"
          />
        </label>

        <p className="text-sm text-slate-600">
          {closing
            ? "يشترط انتهاء الفترة وعدم وجود مسودات أو قيود غير متوازنة."
            : "إعادة الفتح إجراء استثنائي يوثق في سجل التدقيق."}
        </p>

        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            name="confirmed"
            value="yes"
            required
          />
          <span>أؤكد تنفيذ هذا الإجراء.</span>
        </label>

        <button
          type="submit"
          className={
            closing
              ? "rounded-lg bg-red-700 px-4 py-2 font-bold text-white"
              : "rounded-lg bg-amber-600 px-4 py-2 font-bold text-white"
          }
        >
          {label}
        </button>
        <HouseholdDialogPending />
      </form>
    </HouseholdActionDialog>
  );
}