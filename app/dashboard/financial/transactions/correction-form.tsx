"use client";

import HouseholdActionDialog, { HouseholdDialogPending } from "../HouseholdActionDialog";



import { useState } from "react";
import { useFormStatus } from "react-dom";

import {
  cancelTransaction,
  reverseTransaction
} from "./actions";

function SubmitButton({
  disabled,
  mode
}: {
  disabled: boolean;
  mode: "cancel" | "reverse";
}) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={disabled || pending}
      className="rounded-lg bg-red-700 px-4 py-2 text-white disabled:bg-slate-400"
    >
      {pending
        ? "جارٍ التنفيذ..."
        : mode === "cancel"
          ? "تأكيد الإلغاء"
          : "تأكيد العكس"}
    </button>
  );
}

export default function CorrectionForm({
  id,
  number,
  amount,
  date,
  today,
  enabled,
  mode,
  recognition,
  liabilityName
}: {
  id: string;
  number: string;
  amount: string;
  date: string;
  today: string;
  enabled: boolean;
  mode: "cancel" | "reverse";
  recognition: boolean;
  liabilityName: string | null;
}) {
  const [confirmed, setConfirmed] = useState(false);
  const [reason, setReason] = useState("");
  const [disposition, setDisposition] = useState("");

  const label = mode === "cancel"
    ? "إلغاء المسودة"
    : "عكس الحركة";

  if (!enabled) {
    return (
      <button
        type="button"
        disabled
        className="mt-2 cursor-not-allowed rounded-lg bg-slate-300 px-4 py-2 text-slate-600"
      >
        {label} - مغلق
      </button>
    );
  }

  return (
    <HouseholdActionDialog title={label + " — " + number} triggerLabel={label} description={date + " — " + amount + " د.ب"} danger onDismiss={() => { setConfirmed(false); setReason(""); setDisposition(""); }}>
      <form
        action={mode === "cancel" ? cancelTransaction : reverseTransaction}
        className="mt-3 space-y-3"
        onSubmit={event => {
          if (
            !confirmed ||
            !window.confirm(
              label + " " + number +
              " بمبلغ " + amount +
              " دينار بحريني؟"
            )
          ) {
            event.preventDefault();
          }
        }}
      >
        <input
          type="hidden"
          name="transaction_id"
          value={id}
        />

        <p className="text-xs text-slate-600">
          {mode === "cancel"
            ? "تلغى المسودة دون حذف السجل."
            : "ينشأ قيد عكسي مستقل مع حفظ الحركة الأصلية."}
        </p>

        {mode === "reverse" && (
          <label className="block text-sm">
            تاريخ العكس
            <input
              type="date"
              name="transaction_date"
              min={date}
              max={today}
              defaultValue={today}
              required
              className="mt-1 w-full rounded border p-2"
            />
          </label>
        )}

        {recognition && (
          <label className="block text-sm">
            مصير الالتزام: {liabilityName}
            <select
              name="liability_disposition"
              value={disposition}
              onChange={event => {
                setDisposition(event.target.value);
                setConfirmed(false);
              }}
              required
              className="mt-1 w-full rounded border p-2"
            >
              <option value="">اختر مصير الالتزام</option>
              <option value="draft">
                إعادته إلى المسودة
              </option>
              <option value="cancelled">
                إلغاؤه نهائياً
              </option>
            </select>
          </label>
        )}

        <label className="block text-sm">
          السبب الإلزامي
          <textarea
            name="reason"
            value={reason}
            onChange={event => {
              setReason(event.target.value);
              setConfirmed(false);
            }}
            minLength={3}
            maxLength={500}
            required
            rows={3}
            className="mt-1 w-full rounded border p-2"
          />
        </label>

        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            name="confirmed"
            value="yes"
            checked={confirmed}
            onChange={event =>
              setConfirmed(event.target.checked)
            }
            required
          />
          أؤكد مراجعة الحركة والسبب والنتائج
        </label>

        <SubmitButton
          mode={mode}
          disabled={
            !confirmed ||
            reason.trim().length < 3 ||
            (recognition && !disposition)
          }
        />
        <HouseholdDialogPending />
      </form>
    </HouseholdActionDialog>
  );
}