"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

import { requireHouseholdFinancialAccess } from "../../../../lib/household-financial-access";
import { getHouseholdPool } from "../../../../lib/household-db";

import {
  executeHouseholdFinancialOperation,
  getHouseholdFinancialReadiness,
  type HouseholdFinancialOperation
} from "../../../../lib/household-financial-service";

const path = "/dashboard/financial/liabilities";

function value(form: FormData, name: string) {
  return String(form.get(name) ?? "").trim();
}

async function run(
  operation: HouseholdFinancialOperation,
  payload: Record<string, unknown>
) {
  await requireHouseholdFinancialAccess();

  let result = "saved";

  try {
    const { readiness } = await getHouseholdFinancialReadiness();

    if (readiness.financial_execution_enabled !== false) {
      throw new Error("Execution lock required");
    }

    await executeHouseholdFinancialOperation(operation, payload);
  } catch {
    result = "failed";
  }

  revalidatePath(path);
  revalidatePath("/dashboard/financial/accounts");
  revalidatePath("/dashboard/financial/transactions");
  revalidatePath("/dashboard/financial/opening-balances");

  redirect(path + "?result=" + result);
}

export async function createLiability(form: FormData) {
  await run("create_liability_draft", {
    liability_name: value(form, "liability_name"),
    creditor_name: value(form, "creditor_name"),
    original_amount: value(form, "original_amount"),
    previously_paid_principal:
      value(form, "previously_paid_principal") || "0",
    start_date: value(form, "start_date"),
    repayment_type: value(form, "repayment_type"),
    origin_type: value(form, "origin_type"),
    parent_account_code: value(form, "parent_account_code"),
    notes: value(form, "notes")
  });
}

export async function updateLiability(form: FormData) {
  await run("update_liability_draft", {
    liability_id: value(form, "liability_id"),
    liability_name: value(form, "liability_name"),
    creditor_name: value(form, "creditor_name"),
    notes: value(form, "notes"),
    reason: value(form, "reason")
  });
}

export async function saveInstallments(form: FormData) {
  await requireHouseholdFinancialAccess();

  const raw = value(form, "installments");

  if (raw.length > 100000) {
    redirect(path + "?result=invalid");
  }

  const lines = raw.split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean);

  if (
    lines.length < 1 ||
    lines.length > 600 ||
    lines.some(line => line.split(",").length !== 4)
  ) {
    redirect(path + "?result=invalid");
  }

  const installments = lines.map(line => {
    const [
      due_date,
      principal_amount,
      interest_amount,
      fee_amount
    ] = line.split(",").map(v => v.trim());

    return {
      due_date,
      principal_amount,
      interest_amount,
      fee_amount
    };
  });

  await run("set_liability_installments", {
    liability_id: value(form, "liability_id"),
    installments,
    reason: value(form, "reason")
  });
}

export async function recognizeLiability(form: FormData) {
  await run("create_liability_recognition_draft", {
    liability_id: value(form, "liability_id"),
    transaction_date: value(form, "transaction_date"),
    recognition_type: value(form, "recognition_type"),
    counterpart_account_id:
      value(form, "counterpart_account_id") || null,
    category_id: value(form, "category_id") || null
  });
}

export async function initializeFinancingCategory(form: FormData) {
  await requireHouseholdFinancialAccess();

  if (
    process.env.HOUSEHOLD_FINANCING_CATEGORY_ENABLED !== "true" ||
    form.get("confirm") !== "yes"
  ) {
    redirect(path + "?result=locked");
  }

  let result = "category_ready";

  try {
    const { readiness } = await getHouseholdFinancialReadiness();

    if (readiness.financial_execution_enabled !== false) {
      throw new Error("Execution lock required");
    }

    const pool = getHouseholdPool();

    const accounts = (
      await pool.query(
        "SELECT * FROM household.list_financial_accounts()"
      )
    ).rows;

    const account = accounts.find(a =>
      a.account_code === "50018" &&
      a.account_type === "expense" &&
      a.active &&
      !a.is_system
    );

    if (!account ||
        account.account_name !== "فوائد وتكاليف التمويل" ||
        accounts.some(a => a.parent_id === account.id)) {
      throw new Error("Invalid financing account");
    }

    const categories = (
      await pool.query(
        "SELECT * FROM household.list_financial_categories()"
      )
    ).rows;

    const existing = categories.find(c =>
      c.category_code === "50018"
    );

    if (existing) {
      if (
        existing.account_id !== account.id ||
        existing.category_type !== "expense" ||
        existing.category_name !== "فوائد وتكاليف التمويل" ||
        existing.parent_id !== null ||
        !existing.active
      ) {
        throw new Error("Financing category conflict");
      }
    } else {
      await executeHouseholdFinancialOperation(
        "create_financial_category",
        {
          category_code: "50018",
          category_name: "فوائد وتكاليف التمويل",
          category_type: "expense",
          account_id: account.id
        }
      );
    }
  } catch {
    result = "failed";
  }

  revalidatePath(path);
  redirect(path + "?result=" + result);
}