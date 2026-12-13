"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

import {
  requireHouseholdFinancialAccess
} from "../../../../lib/household-financial-access";

import {
  executeHouseholdFinancialOperation,
  getHouseholdFinancialReadiness
} from "../../../../lib/household-financial-service";

import {
  listHouseholdFinancialTransactions
} from "../../../../lib/household-financial-transactions";

const path = "/dashboard/financial/transactions";

const allowedTypes = new Set([
  "opening_balance",
  "income",
  "expense",
  "transfer",
  "adjustment",
  "liability",
  "liability_payment"
]);

export async function postTransaction(form: FormData) {
  await requireHouseholdFinancialAccess();

  let result = "failed";

  try {
    const id = String(
      form.get("transaction_id") ?? ""
    ).trim();

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) ||
      form.get("confirmed") !== "yes"
    ) {
      throw new Error("Invalid posting confirmation");
    }

    const { readiness } =
      await getHouseholdFinancialReadiness();

    if (
      process.env.HOUSEHOLD_POSTING_ENABLED !== "true" ||
      readiness.financial_execution_enabled !== true
    ) {
      throw new Error("Posting locked");
    }

    const transactions =
      await listHouseholdFinancialTransactions();

    const transaction =
      transactions.find(item => item.id === id);

    if (
      !transaction ||
      transaction.status !== "draft" ||
      !transaction.is_balanced ||
      transaction.is_reversed ||
      !allowedTypes.has(transaction.transaction_type)
    ) {
      throw new Error("Transaction not eligible");
    }

    const response =
      await executeHouseholdFinancialOperation(
        "post_financial_transaction",
        { transaction_id: id }
      );

    if (
      response.result?.posted !== true ||
      response.result?.status !== "posted" ||
      response.result?.transaction_id !== id
    ) {
      throw new Error("Unexpected posting result");
    }

    result = "posted";

  } catch {
    result = "failed";
  }

  revalidatePath("/dashboard/financial", "layout");

  redirect(path + "?result=" + result);
}

async function correctTransaction(
  form: FormData,
  mode: "cancel" | "reverse"
) {
  await requireHouseholdFinancialAccess();

  let result = "correction_failed";

  try {
    const id = String(
      form.get("transaction_id") ?? ""
    ).trim();

    const reason = String(
      form.get("reason") ?? ""
    ).trim();

    const disposition = String(
      form.get("liability_disposition") ?? ""
    ).trim();

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) ||
      reason.length < 3 ||
      reason.length > 500 ||
      form.get("confirmed") !== "yes"
    ) {
      throw new Error("Invalid correction request");
    }

    const { readiness } =
      await getHouseholdFinancialReadiness();

    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Bahrain",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(new Date());

    const enabled = mode === "cancel"
      ? process.env.HOUSEHOLD_CANCELLATION_ENABLED === "true"
      : process.env.HOUSEHOLD_REVERSAL_ENABLED === "true";

    if (
      !enabled ||
      readiness.financial_execution_enabled !== true ||
      today < "2026-12-13"
    ) {
      throw new Error("Financial correction locked");
    }

    const transactions =
      await listHouseholdFinancialTransactions();

    const transaction =
      transactions.find(item => item.id === id);

    if (
      !transaction ||
      !allowedTypes.has(transaction.transaction_type) ||
      transaction.is_reversed ||
      transaction.reversal_of_id !== null ||
      transaction.status !== (
        mode === "cancel" ? "draft" : "posted"
      )
    ) {
      throw new Error("Transaction not eligible");
    }

    const recognition =
      transaction.liability_operation === "opening_balance" ||
      transaction.liability_operation === "recognition";

    if (
      recognition
        ? !["draft", "cancelled"].includes(disposition)
        : disposition !== ""
    ) {
      throw new Error("Invalid liability disposition");
    }

    const payload: Record<string, unknown> = {
      transaction_id: id,
      reason
    };

    if (recognition) {
      payload.liability_disposition = disposition;
    }

    if (mode === "reverse") {
      const date = String(
        form.get("transaction_date") ?? ""
      );

      if (
        !transaction.is_balanced ||
        !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        date < transaction.transaction_date ||
        date > today
      ) {
        throw new Error("Invalid reversal date");
      }

      payload.transaction_date = date;
    }

    const response =
      await executeHouseholdFinancialOperation(
        mode === "cancel"
          ? "cancel_financial_transaction"
          : "reverse_financial_transaction",
        payload
      );

    const data = response.result;

    if (
      data?.historical_records_preserved !== true ||
      (
        mode === "cancel"
          ? data?.status !== "cancelled" ||
            data?.transaction_id !== id
          : data?.status !== "posted" ||
            data?.original_transaction_id !== id ||
            typeof data?.reversal_transaction_id !== "string"
      )
    ) {
      throw new Error("Unexpected correction result");
    }

    result = mode === "cancel"
      ? "cancelled"
      : "reversed";

  } catch {
    result = "correction_failed";
  }

  revalidatePath("/dashboard/financial", "layout");

  redirect(path + "?result=" + result);
}

export async function cancelTransaction(form: FormData) {
  await correctTransaction(form, "cancel");
}

export async function reverseTransaction(form: FormData) {
  await correctTransaction(form, "reverse");
}
