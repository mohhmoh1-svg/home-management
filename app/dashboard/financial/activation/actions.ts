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
  getHouseholdActivationStatus
} from "../../../../lib/household-financial-activation";

const path = "/dashboard/financial/activation";

export async function controlFinancialExecution(form: FormData) {
  await requireHouseholdFinancialAccess();

  const mode = String(form.get("mode") ?? "");
  const reason = String(form.get("reason") ?? "").trim();
  const approvalId = String(form.get("approval_id") ?? "");

  if (
    reason.length < 3 ||
    reason.length > 500 ||
    form.get("confirmed") !== "yes"
  ) {
    redirect(path + "?result=invalid");
  }

  let result = "failed";

  try {
    const state = await getHouseholdActivationStatus();

    if (mode === "approve") {

      if (
        state.opening_balances_approved ||
        state.financial_execution_enabled ||
        state.previously_activated
      ) {
        throw new Error("Approval unavailable");
      }

      const date = String(form.get("opening_date") ?? "");

      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        throw new Error("Invalid opening date");
      }

      const accounts = state.accounts.map(a => {
        const amount = String(
          form.get("amount_" + a.account_id) ?? ""
        ).trim();

        if (
          !/^\d{1,15}(\.\d{1,3})?$/.test(amount) ||
          form.get("confirm_" + a.account_id) !== "yes"
        ) {
          throw new Error("Unconfirmed account");
        }

        return {
          account_id: a.account_id,
          amount
        };
      });

      await executeHouseholdFinancialOperation(
        "approve_opening_balances",
        {
          opening_date: date,
          reason,
          confirmed: true,
          accounts
        }
      );

      result = "approved";

    } else if (mode === "revoke") {

      if (
        !state.opening_balances_approved ||
        state.previously_activated ||
        state.financial_execution_enabled ||
        approvalId !== state.approval_id
      ) {
        throw new Error("Revocation unavailable");
      }

      await executeHouseholdFinancialOperation(
        "revoke_opening_approval",
        {
          approval_id: approvalId,
          reason,
          confirmed: true
        }
      );

      result = "revoked";

    } else if (mode === "activate" || mode === "stop") {

      const enabled = mode === "activate";

      if (
        enabled === state.financial_execution_enabled ||
        (enabled && (
          !state.activation_date_reached ||
          !state.opening_balances_approved ||
          approvalId !== state.approval_id
        ))
      ) {
        throw new Error("Execution transition unavailable");
      }

      await executeHouseholdFinancialOperation(
        "set_financial_execution",
        {
          enabled,
          approval_id: approvalId,
          reason,
          confirmed: true
        }
      );

      result = enabled ? "activated" : "stopped";
    }

  } catch {
    result = "failed";
  }

  revalidatePath("/dashboard/financial", "layout");
  redirect(path + "?result=" + result);
}