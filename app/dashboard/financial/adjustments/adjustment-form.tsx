"use client";

import { HouseholdDialogPending } from "../HouseholdActionDialog";

import { useState } from "react";

import type {
  FinancialAccount
} from "../../../../lib/household-financial-accounts";

import type {
  FinancialAdjustment,
  AdjustmentCategory
} from "../../../../lib/household-financial-adjustments";

import {
  createAdjustment,
  updateAdjustment
} from "./actions";

type Entry = {
  account_id: string;
  category_id: string;
  debit_amount: string;
  credit_amount: string;
};

const blank = (): Entry => ({
  account_id: "",
  category_id: "",
  debit_amount: "0",
  credit_amount: "0"
});

function units(value: string): bigint | null {
  if (!/^[0-9]{1,15}(\.[0-9]{1,3})?$/.test(value)) {
    return null;
  }

  const [whole, fraction = ""] = value.split(".");

  return BigInt(whole) * BigInt(1000) +
    BigInt(fraction.padEnd(3, "0"));
}

function money(value: bigint) {
  const negative = value < BigInt(0);
  const absolute = negative ? -value : value;

  return (negative ? "-" : "") +
    (absolute / BigInt(1000)).toString() + "." +
    (absolute % BigInt(1000)).toString().padStart(3, "0");
}

const field =
  "w-full rounded-lg border border-slate-300 bg-white p-2";

export default function AdjustmentForm({
  accounts,
  categories,
  adjustment,
  enabled,
  today
}: {
  accounts: FinancialAccount[];
  categories: AdjustmentCategory[];
  adjustment?: FinancialAdjustment;
  enabled: boolean;
  today: string;
}) {
  const [entries, setEntries] = useState<Entry[]>(
    adjustment
      ? adjustment.entries.map(e => ({
          account_id: e.account_id,
          category_id: e.category_id ?? "",
          debit_amount: e.debit_amount,
          credit_amount: e.credit_amount
        }))
      : [blank(), blank()]
  );

  const [pending, setPending] = useState(false);

  function change(index: number, patch: Partial<Entry>) {
    setEntries(previous =>
      previous.map((entry, i) =>
        i === index ? { ...entry, ...patch } : entry
      )
    );
  }

  const debit = entries.reduce(
    (sum, e) => sum + (units(e.debit_amount) ?? BigInt(0)),
    BigInt(0)
  );

  const credit = entries.reduce(
    (sum, e) => sum + (units(e.credit_amount) ?? BigInt(0)),
    BigInt(0)
  );

  const valid = entries.every(e => {
    const d = units(e.debit_amount);
    const c = units(e.credit_amount);

    const account = accounts.find(
      a => a.id === e.account_id
    );

    if (!account || d === null || c === null) {
      return false;
    }

    if (!(
      (d > BigInt(0) && c === BigInt(0)) ||
      (c > BigInt(0) && d === BigInt(0))
    )) {
      return false;
    }

    if (["income", "expense"].includes(account.account_type)) {
      return categories.some(category =>
        category.id === e.category_id &&
        category.account_id === account.id &&
        category.category_type === account.account_type &&
        category.active
      );
    }

    return !e.category_id;
  });

  const balanced =
    valid &&
    debit > BigInt(0) &&
    debit === credit &&
    new Set(entries.map(e => e.account_id)).size >= 2;

  return (
    <form
      action={adjustment ? updateAdjustment : createAdjustment}
      onSubmit={event => {
        if (!enabled || !balanced || pending) {
          event.preventDefault();
          return;
        }
        setPending(true);
      }}
      className="space-y-5"
    >
      {adjustment && (
        <input
          type="hidden"
          name="transaction_id"
          value={adjustment.id}
        />
      )}

      <input
        type="hidden"
        name="entries"
        value={JSON.stringify(entries)}
      />

      <fieldset disabled={!enabled || pending} className="space-y-5">
        <div className="grid gap-4 md:grid-cols-2">
          <label>
            تاريخ التسوية
            <input
              className={field}
              type="date"
              name="transaction_date"
              defaultValue={adjustment?.transaction_date ?? today}
              max={today}
              required
            />
          </label>

          <label>
            الرقم المرجعي
            <input
              className={field}
              name="reference_no"
              maxLength={200}
              defaultValue={adjustment?.reference_no ?? ""}
            />
          </label>

          <label>
            وصف التسوية
            <input
              className={field}
              name="description"
              minLength={3}
              maxLength={1000}
              defaultValue={adjustment?.description ?? ""}
              required
            />
          </label>

          <label>
            {adjustment ? "سبب التعديل" : "سبب التسوية"}
            <input
              className={field}
              name="reason"
              minLength={3}
              maxLength={500}
              required
            />
          </label>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[850px] text-sm">
            <thead className="bg-slate-100">
              <tr>
                {["#", "الحساب", "التصنيف", "مدين", "دائن", "حذف"]
                  .map(label => (
                    <th key={label} className="p-3">{label}</th>
                  ))}
              </tr>
            </thead>

            <tbody>
              {entries.map((entry, index) => {
                const account = accounts.find(
                  a => a.id === entry.account_id
                );

                const needsCategory =
                  account &&
                  ["income", "expense"].includes(
                    account.account_type
                  );

                return (
                  <tr key={index} className="border-b">
                    <td className="p-2">{index + 1}</td>

                    <td className="p-2">
                      <select
                        className={field}
                        value={entry.account_id}
                        onChange={e => change(index, {
                          account_id: e.target.value,
                          category_id: ""
                        })}
                        required
                      >
                        <option value="">اختر الحساب</option>
                        {accounts.map(a => (
                          <option key={a.id} value={a.id}>
                            {a.account_code} - {a.account_name}
                          </option>
                        ))}
                      </select>
                    </td>

                    <td className="p-2">
                      <select
                        className={field}
                        value={entry.category_id}
                        disabled={!needsCategory}
                        required={!!needsCategory}
                        onChange={e => change(index, {
                          category_id: e.target.value
                        })}
                      >
                        <option value="">بدون تصنيف</option>

                        {categories.filter(c =>
                          c.active &&
                          c.account_id === entry.account_id &&
                          c.category_type === account?.account_type
                        ).map(c => (
                          <option key={c.id} value={c.id}>
                            {c.category_name}
                          </option>
                        ))}
                      </select>
                    </td>

                    {(["debit_amount", "credit_amount"] as const)
                      .map(name => (
                        <td key={name} className="p-2">
                          <input
                            className={field + " min-w-28"}
                            inputMode="decimal"
                            dir="ltr"
                            value={entry[name]}
                            onChange={e => change(index, {
                              [name]: e.target.value
                            })}
                          />
                        </td>
                      ))}

                    <td className="p-2">
                      <button
                        type="button"
                        disabled={entries.length <= 2}
                        onClick={() => setEntries(previous =>
                          previous.filter((_, i) => i !== index)
                        )}
                        className="text-red-700 disabled:opacity-30" data-management-button-tone="danger"
                      >
                        حذف
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <button
          type="button"
          disabled={entries.length >= 100}
          onClick={() => setEntries(previous =>
            [...previous, blank()]
          )}
          className="rounded-lg bg-slate-700 px-4 py-2 text-white disabled:opacity-40" data-management-button-tone="success"
        >
          + إضافة قيد
        </button>

        <div className="grid gap-3 md:grid-cols-3">
          {[
            ["إجمالي المدين", money(debit)],
            ["إجمالي الدائن", money(credit)],
            ["الفرق", money(debit - credit)]
          ].map(([label, amount]) => (
            <div key={label} className="rounded-lg bg-slate-100 p-4">
              <p>{label}</p>
              <p className="text-xl font-bold">{amount} د.ب</p>
            </div>
          ))}
        </div>

        <p className={balanced ? "text-green-700" : "text-red-700"}>
          {balanced
            ? "القيود متوازنة"
            : "يرجى استكمال القيود وتحقيق التوازن"}
        </p>

        <button
          type="submit"
          disabled={!enabled || !balanced || pending}
          className="rounded-lg bg-blue-700 px-5 py-3 text-white disabled:opacity-40" data-management-button-tone="success"
        >
          {pending
            ? "جارٍ الحفظ..."
            : adjustment
              ? "حفظ تعديل التسوية"
              : "حفظ مسودة التسوية"}
        </button>
      </fieldset>

      {!enabled && (
        <p className="text-amber-800">
          صلاحية الحفظ مغلقة حالياً.
        </p>
      )}
      <HouseholdDialogPending />
    </form>
  );
}
