"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import {
  requireHouseholdFinancialAccess
} from "../../../lib/household-financial-access";
import {
  executeHouseholdFinancialOperation
} from "../../../lib/household-financial-service";

export async function createIncomeExpenseDraft(formData: FormData) {
  await requireHouseholdFinancialAccess();

  const type = String(formData.get("transaction_type") ?? "");

  if (type !== "income" && type !== "expense") {
    redirect("/dashboard/financial");
  }

  const path = type === "income"
    ? "/dashboard/financial/income"
    : "/dashboard/financial/expenses";

  if (
    process.env.HOUSEHOLD_FINANCIAL_OPERATIONS_ENABLED !== "true" ||
    process.env.HOUSEHOLD_INCOME_EXPENSE_CREATION_ENABLED !== "true"
  ) {
    redirect(path + "?result=locked");
  }

  const categoryId = String(formData.get("category_id") ?? "");
  const paymentAccountId = String(formData.get("payment_account_id") ?? "");
  const method = String(formData.get("payment_method") ?? "");
  const amount = String(formData.get("amount") ?? "").trim();
  const date = String(formData.get("transaction_date") ?? "");
  const description = String(formData.get("description") ?? "").trim();
  const reference = String(formData.get("reference_no") ?? "").trim();

  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bahrain",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());

  const parsedDate = new Date(date + "T00:00:00Z");

  if (
    !uuid.test(categoryId) ||
    !uuid.test(paymentAccountId) ||
    !["cash", "benefitpay", "bank_transfer", "bank_card",
      "cheque", "other"].includes(method) ||
    !/^[0-9]{1,15}(\.[0-9]{1,3})?$/.test(amount) ||
    !/[1-9]/.test(amount) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(parsedDate.getTime()) ||
    parsedDate.toISOString().slice(0, 10) !== date ||
    date > today ||
    description.length < 1 ||
    description.length > 1000 ||
    reference.length > 200
  ) {
    redirect(path + "?result=invalid");
  }

  let result = "created";

  try {
    await executeHouseholdFinancialOperation(
      "create_income_expense_draft",
      {
        transaction_type: type,
        category_id: categoryId,
        payment_account_id: paymentAccountId,
        payment_method: method,
        amount,
        transaction_date: date,
        description,
        reference_no: reference || null
      }
    );
  } catch {
    result = "failed";
  }

  revalidatePath(path);
  revalidatePath("/dashboard/financial/transactions");
  revalidatePath("/dashboard/financial/reports");

  redirect(path + "?result=" + result);
}

export async function updateIncomeExpenseDraft(formData: FormData) {
  await requireHouseholdFinancialAccess();

  const type = String(formData.get("transaction_type") ?? "");

  if (type !== "income" && type !== "expense") {
    redirect("/dashboard/financial");
  }

  const path = type === "income"
    ? "/dashboard/financial/income"
    : "/dashboard/financial/expenses";

  if (
    process.env.HOUSEHOLD_FINANCIAL_OPERATIONS_ENABLED !== "true" ||
    process.env.HOUSEHOLD_INCOME_EXPENSE_UPDATE_ENABLED !== "true"
  ) {
    redirect(path + "?result=update_locked");
  }

  const transactionId = String(formData.get("transaction_id") ?? "");
  const categoryId = String(formData.get("category_id") ?? "");
  const paymentAccountId = String(formData.get("payment_account_id") ?? "");
  const method = String(formData.get("payment_method") ?? "");
  const amount = String(formData.get("amount") ?? "").trim();
  const date = String(formData.get("transaction_date") ?? "");
  const description = String(formData.get("description") ?? "").trim();
  const reference = String(formData.get("reference_no") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();

  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bahrain",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());

  const parsedDate = new Date(date + "T00:00:00Z");

  if (
    !uuid.test(transactionId) ||
    !uuid.test(categoryId) ||
    !uuid.test(paymentAccountId) ||
    !["cash", "benefitpay", "bank_transfer",
      "bank_card", "cheque", "other"].includes(method) ||
    !/^[0-9]{1,15}(\.[0-9]{1,3})?$/.test(amount) ||
    !/[1-9]/.test(amount) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(parsedDate.getTime()) ||
    parsedDate.toISOString().slice(0, 10) !== date ||
    date > today ||
    description.length < 1 ||
    description.length > 1000 ||
    reference.length > 200 ||
    reason.length < 3 ||
    reason.length > 500
  ) {
    redirect(path + "?result=update_invalid");
  }

  let result = "updated";

  try {
    await executeHouseholdFinancialOperation(
      "update_income_expense_draft",
      {
        transaction_id: transactionId,
        transaction_type: type,
        category_id: categoryId,
        payment_account_id: paymentAccountId,
        payment_method: method,
        amount,
        transaction_date: date,
        description,
        reference_no: reference || null,
        reason
      }
    );
  } catch {
    result = "update_failed";
  }

  revalidatePath(path);
  revalidatePath("/dashboard/financial/transactions");
  revalidatePath("/dashboard/financial/reports");

  redirect(path + "?result=" + result);
}