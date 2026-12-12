"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

import { requireHouseholdFinancialAccess } from "../../../../lib/household-financial-access";

import {
  executeHouseholdFinancialOperation,
  getHouseholdFinancialReadiness
} from "../../../../lib/household-financial-service";

const path = "/dashboard/financial/adjustments";

function value(form: FormData, name: string) {
  return String(form.get(name) ?? "").trim();
}

async function save(form: FormData, update: boolean) {
  await requireHouseholdFinancialAccess();

  let result = "saved";

  try {
    const { readiness } =
      await getHouseholdFinancialReadiness();

    if (readiness.financial_execution_enabled !== false) {
      throw new Error("Execution lock required");
    }

    const raw = value(form, "entries");

    if (!raw || raw.length > 100000) {
      throw new Error("Invalid entries");
    }

    const entries = JSON.parse(raw);

    if (
      !Array.isArray(entries) ||
      entries.length < 2 ||
      entries.length > 100
    ) {
      throw new Error("Invalid entry count");
    }

    const payload: Record<string, unknown> = {
      transaction_date: value(form, "transaction_date"),
      description: value(form, "description"),
      reference_no: value(form, "reference_no"),
      reason: value(form, "reason"),
      entries
    };

    if (update) {
      payload.transaction_id =
        value(form, "transaction_id");
    }

    await executeHouseholdFinancialOperation(
      update
        ? "update_adjustment_draft"
        : "create_adjustment_draft",
      payload
    );

  } catch {
    result = "failed";
  }

  revalidatePath(path);
  revalidatePath("/dashboard/financial/transactions");
  revalidatePath("/dashboard/financial/reports");

  redirect(path + "?result=" + result);
}

export async function createAdjustment(form: FormData) {
  await save(form, false);
}

export async function updateAdjustment(form: FormData) {
  await save(form, true);
}
