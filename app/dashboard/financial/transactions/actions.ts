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