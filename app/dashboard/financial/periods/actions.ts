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
