"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

import {
  requireHouseholdFinancialAccess
} from "../../../../lib/household-financial-access";

import {
  executeHouseholdFinancialOperation
} from "../../../../lib/household-financial-service";

const path = "/dashboard/financial/transfers";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const methods = [
  "cash",
  "benefitpay",
  "bank_transfer",
  "cheque",
  "other"
];

async function saveTransfer(
  formData: FormData,
  editing: boolean
) {
  await requireHouseholdFinancialAccess();

  const enabled =
    process.env.HOUSEHOLD_FINANCIAL_OPERATIONS_ENABLED === "true" &&
    (editing
      ? process.env.HOUSEHOLD_TRANSFER_UPDATE_ENABLED === "true"
      : process.env.HOUSEHOLD_TRANSFER_CREATION_ENABLED === "true");

  if (!enabled) {
    redirect(`${path}?result=locked`);
  }

  const source = String(
    formData.get("source_account_id") ?? ""
  );

  const destination = String(
    formData.get("destination_account_id") ?? ""
  );

  const transactionId = String(
    formData.get("transaction_id") ?? ""
  );

  const amount = String(
    formData.get("amount") ?? ""
  ).trim();

  const date = String(
    formData.get("transaction_date") ?? ""
  );

  const method = String(
    formData.get("payment_method") ?? ""
  );

  const description = String(
    formData.get("description") ?? ""
  ).trim();

  const reference = String(
    formData.get("reference_no") ?? ""
  ).trim();

  const reason = String(
    formData.get("reason") ?? ""
  ).trim();

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bahrain",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());

  const parsedDate = new Date(`${date}T00:00:00Z`);

  if (
    !uuidPattern.test(source) ||
    !uuidPattern.test(destination) ||
    source === destination ||
    (editing && !uuidPattern.test(transactionId)) ||
    !/^[0-9]{1,15}(\.[0-9]{1,3})?$/.test(amount) ||
    !/[1-9]/.test(amount) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    Number.isNaN(parsedDate.getTime()) ||
    parsedDate.toISOString().slice(0, 10) !== date ||
    date > today ||
    !methods.includes(method) ||
    description.length < 1 ||
    description.length > 1000 ||
    reference.length > 200 ||
    (editing && (reason.length < 3 || reason.length > 500))
  ) {
    redirect(`${path}?result=invalid`);
  }

  const payload: Record<string, unknown> = {
    source_account_id: source,
    destination_account_id: destination,
    amount,
    transaction_date: date,
    payment_method: method,
    description,
    reference_no: reference
  };

  if (editing) {
    payload.transaction_id = transactionId;
    payload.transaction_type = "transfer";
    payload.reason = reason;
  }

  try {
    await executeHouseholdFinancialOperation(
      editing
        ? "update_transfer_draft"
        : "create_transfer_draft",
      payload
    );
  } catch {
    redirect(`${path}?result=failed`);
  }

  revalidatePath(path);
  revalidatePath("/dashboard/financial/transactions");
  revalidatePath("/dashboard/financial/reports");

  redirect(
    `${path}?result=${editing ? "updated" : "created"}`
  );
}

export async function createTransferDraft(formData: FormData) {
  await saveTransfer(formData, false);
}

export async function updateTransferDraft(formData: FormData) {
  await saveTransfer(formData, true);
}