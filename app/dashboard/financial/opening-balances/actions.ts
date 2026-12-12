"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import {
  requireHouseholdFinancialAccess
} from "../../../../lib/household-financial-access";
import {
  executeHouseholdFinancialOperation
} from "../../../../lib/household-financial-service";
import {
  listHouseholdFinancialAccounts
} from "../../../../lib/household-financial-accounts";
import {
  listHouseholdFinancialPeriods
} from "../../../../lib/household-financial-periods";

import {
  openingCancellationEnabled,
  getOpeningCancellationEligibility
} from "../../../../lib/household-opening-cancellation";

import {
  listHouseholdOpeningBalances
} from "../../../../lib/household-financial-opening-balances";

const path = "/dashboard/financial/opening-balances";

export async function createOpeningBalance(formData: FormData) {
  await requireHouseholdFinancialAccess();

  const accountId = String(formData.get("account_id") ?? "");
  const amount = String(formData.get("amount") ?? "").trim();
  const date = String(formData.get("transaction_date") ?? "");
  const description =
    String(formData.get("description") ?? "").trim() || "رصيد افتتاحي";

  const parsedDate = new Date(date + "T00:00:00Z");

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(accountId) ||
    !/^\d{1,15}(\.\d{1,3})?$/.test(amount) ||
    !/[1-9]/.test(amount) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(parsedDate.getTime()) ||
    parsedDate.toISOString().slice(0, 10) !== date ||
    date.startsWith("0000") ||
    description.length > 1000
  ) {
    redirect(path + "?result=invalid");
  }

  let result = "created";

  try {
    const [accounts, periods] = await Promise.all([
      listHouseholdFinancialAccounts(),
      listHouseholdFinancialPeriods()
    ]);

    const eligible = accounts.some(a =>
      a.id === accountId &&
      a.active &&
      !a.is_system &&
      ["asset", "liability"].includes(a.account_type) &&
      !accounts.some(child => child.parent_id === a.id)
    );

    const openPeriod = periods.some(p =>
      p.status === "open" &&
      p.start_date <= date &&
      p.end_date >= date
    );

    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Bahrain",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(new Date());

    if (!eligible || !openPeriod || date > today) {
      result = "invalid";
    } else {
      await executeHouseholdFinancialOperation(
        "create_opening_balance",
        {
          account_id: accountId,
          amount,
          transaction_date: date,
          description
        }
      );
    }
  } catch {
    result = "failed";
  }

  revalidatePath(path);
  revalidatePath("/dashboard/financial/transactions");

  redirect(path + "?result=" + result);
}

export async function updateOpeningBalance(formData: FormData) {
  await requireHouseholdFinancialAccess();

  if (
    process.env.HOUSEHOLD_FINANCIAL_OPERATIONS_ENABLED !== "true" ||
    process.env.HOUSEHOLD_OPENING_BALANCE_UPDATE_ENABLED !== "true"
  ) {
    redirect(path + "?result=update_locked");
  }

  const transactionId = String(formData.get("transaction_id") ?? "");
  const amount = String(formData.get("amount") ?? "").trim();
  const date = String(formData.get("transaction_date") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();

  const parsedDate = new Date(date + "T00:00:00Z");

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(transactionId) ||
    !/^\d{1,15}(\.\d{1,3})?$/.test(amount) ||
    !/[1-9]/.test(amount) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(parsedDate.getTime()) ||
    parsedDate.toISOString().slice(0, 10) !== date ||
    date.startsWith("0000") ||
    reason.length < 3 ||
    reason.length > 500
  ) {
    redirect(path + "?result=update_invalid");
  }

  let result = "updated";

  try {
    const periods = await listHouseholdFinancialPeriods();

    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Bahrain",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(new Date());

    const openPeriod = periods.some(p =>
      p.status === "open" &&
      p.start_date <= date &&
      p.end_date >= date
    );

    if (!openPeriod || date > today) {
      result = "update_invalid";
    } else {
      await executeHouseholdFinancialOperation(
        "update_opening_balance_draft",
        {
          transaction_id: transactionId,
          amount,
          transaction_date: date,
          reason
        }
      );
    }
  } catch {
    result = "update_failed";
  }

  revalidatePath(path);
  revalidatePath("/dashboard/financial/transactions");

  redirect(path + "?result=" + result);
}

export async function cancelOpeningBalance(formData: FormData) {
  await requireHouseholdFinancialAccess();

  if (!openingCancellationEnabled()) {
    redirect(path + "?result=cancel_locked");
  }

  const transactionId =
    String(formData.get("transaction_id") ?? "");

  const reason =
    String(formData.get("reason") ?? "").trim();

  const confirmed =
    formData.get("confirmed") === "yes";

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(transactionId) ||
    reason.length < 3 ||
    reason.length > 500 ||
    !confirmed
  ) {
    redirect(path + "?result=cancel_invalid");
  }

  let result = "cancelled";

  try {
    const [eligibility, balances, periods] =
      await Promise.all([
        getOpeningCancellationEligibility(),
        listHouseholdOpeningBalances(),
        listHouseholdFinancialPeriods()
      ]);

    const balance = balances.find(
      b => b.id === transactionId &&
           b.status === "draft" &&
           !b.is_reversed
    );

    const openPeriod = balance && periods.some(
      p => p.status === "open" &&
           p.start_date <= balance.transaction_date &&
           p.end_date >= balance.transaction_date
    );

    if (!eligibility.enabled) {
      result = "cancel_locked";
    } else if (
      !balance ||
      !openPeriod ||
      eligibility.linkedTransactionIds.has(transactionId)
    ) {
      result = "cancel_invalid";
    } else {
      const response = await executeHouseholdFinancialOperation(
        "cancel_opening_balance_draft",
        {
          transaction_id: transactionId,
          reason,
          confirmed: true
        }
      );

      if (
        response.result.status !== "cancelled" ||
        response.result.posted !== false ||
        response.result.historical_records_preserved !== true
      ) {
        throw new Error("Invalid cancellation result");
      }
    }
  } catch {
    result = "cancel_failed";
  }

  revalidatePath(path);
  revalidatePath("/dashboard/financial/transactions");
  revalidatePath("/dashboard/financial/activation");
  revalidatePath("/dashboard/financial");

  redirect(path + "?result=" + result);
}