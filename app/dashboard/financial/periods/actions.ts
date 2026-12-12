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
  listHouseholdFinancialPeriods
} from "../../../../lib/household-financial-periods";

import {
  getPeriodControlStatus
} from "../../../../lib/household-financial-period-control";

const path = "/dashboard/financial/periods";

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(value + "T00:00:00Z");

  return Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value &&
    !value.startsWith("0000");
}

export async function createFinancialPeriod(formData: FormData) {
  await requireHouseholdFinancialAccess();

  const name = String(formData.get("period_name") ?? "").trim();
  const start = String(formData.get("start_date") ?? "");
  const end = String(formData.get("end_date") ?? "");

  if (
    name.length < 1 ||
    name.length > 200 ||
    !validDate(start) ||
    !validDate(end) ||
    end < start
  ) {
    redirect(path + "?result=invalid");
  }

  let result = "created";

  try {
    const periods = await listHouseholdFinancialPeriods();

    if (periods.some(p =>
      p.start_date <= end && p.end_date >= start
    )) {
      result = "overlap";
    } else {
      await executeHouseholdFinancialOperation(
        "create_financial_period",
        {
          period_name: name,
          start_date: start,
          end_date: end
        }
      );
    }
  } catch {
    result = "failed";
  }

  revalidatePath(path);
  redirect(path + "?result=" + result);
}


export async function changeFinancialPeriodStatus(
  formData: FormData
) {
  await requireHouseholdFinancialAccess();

  const periodId = String(
    formData.get("period_id") ?? ""
  );

  const operation = String(
    formData.get("operation") ?? ""
  );

  const reason = String(
    formData.get("reason") ?? ""
  ).trim();

  const confirmed =
    formData.get("confirmed") === "yes";

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(periodId) ||
    !["close", "reopen"].includes(operation) ||
    reason.length < 3 ||
    reason.length > 500 ||
    !confirmed
  ) {
    redirect(path + "?result=control_invalid");
  }

  let outcome = "control_failed";

  try {
    const [control, periods] = await Promise.all([
      getPeriodControlStatus(),
      listHouseholdFinancialPeriods()
    ]);

    const period = periods.find(p => p.id === periodId);

    const closing = operation === "close";

    if (!period) {
      outcome = "control_invalid";
    } else if (
      closing
        ? !control.closureEnabled
        : !control.reopeningEnabled
    ) {
      outcome = "control_locked";
    } else if (
      closing
        ? period.status !== "open" ||
          period.end_date >= control.today
        : period.status !== "closed"
    ) {
      outcome = "control_ineligible";
    } else {
      const response =
        await executeHouseholdFinancialOperation(
          closing
            ? "close_financial_period"
            : "reopen_financial_period",
          {
            period_id: periodId,
            reason,
            confirmed: true
          }
        );

      const result = response.result;

      if (
        result.period_id !== periodId ||
        result.status !== (closing ? "closed" : "open") ||
        result.historical_records_preserved !== true ||
        result.transactions_modified !== false
      ) {
        throw new Error("Invalid period control result");
      }

      outcome = closing ? "closed" : "reopened";
    }
  } catch {
    outcome = "control_failed";
  }

  revalidatePath("/dashboard/financial", "layout");

  redirect(path + "?result=" + outcome);
}