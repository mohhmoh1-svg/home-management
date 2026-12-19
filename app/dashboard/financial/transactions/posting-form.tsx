"use client";

import HouseholdActionDialog, { HouseholdDialogPending } from "../HouseholdActionDialog";



import { useState } from "react";
import { useFormStatus } from "react-dom";
import { postTransaction } from "./actions";

function SubmitButton({
  disabled
}: {
  disabled: boolean;
}) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={disabled || pending}
      className="rounded-lg bg-blue-700 px-4 py-2 text-white disabled:cursor-not-allowed disabled:bg-slate-400" data-management-button-tone="payment"
    >
      {pending ? "جارٍ الترحيل..." : "ترحيل"}
    </button>
  );
}

export default function PostingForm({
  id,
  number,
  amount,
  enabled
}: {
  id: string;
  number: string;
  amount: string;
  enabled: boolean;
}) {
  const [confirmed, setConfirmed] = useState(false);

  if (!enabled) {
    return (
      <button
        type="button"
        disabled
        className="cursor-not-allowed rounded-lg bg-slate-300 px-4 py-2 text-slate-600" data-management-button-tone="payment"
      >
        الترحيل مغلق
      </button>
    );
  }

  return (
    <HouseholdActionDialog title={"ترحيل الحركة " + number} triggerLabel="ترحيل" description={amount + " د.ب"} onDismiss={() => setConfirmed(false)}>
      <form
      action={postTransaction}
      className="min-w-48 space-y-2"
      onSubmit={event => {
        if (
          !confirmed ||
          !window.confirm(
            "تأكيد ترحيل الحركة " + number +
            " بمبلغ " + amount +
            " دينار بحريني؟ لن يمكن تعديلها بعد الترحيل."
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
        أؤكد مراجعة الحركة
      </label>

      <SubmitButton disabled={!confirmed} />
      <HouseholdDialogPending />
    </form>
    </HouseholdActionDialog>
  );
}