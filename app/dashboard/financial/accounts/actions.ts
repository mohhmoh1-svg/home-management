"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import {
  requireHouseholdFinancialAccess
} from "../../../../lib/household-financial-access";
import {
  executeHouseholdFinancialOperation
} from "../../../../lib/household-financial-service";

const path = "/dashboard/financial/accounts";

export async function createFinancialAccount(formData: FormData) {
  await requireHouseholdFinancialAccess();

  const parentId = String(formData.get("parent_id") ?? "");
  const code = String(formData.get("account_code") ?? "").trim();
  const name = String(formData.get("account_name") ?? "").trim();

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(parentId) ||
    !/^[0-9]{5,12}$/.test(code) ||
    name.length < 1 ||
    name.length > 200
  ) {
    redirect(path + "?result=invalid");
  }

  let result = "created";

  try {
    await executeHouseholdFinancialOperation(
      "create_financial_account",
      {
        parent_id: parentId,
        account_code: code,
        account_name: name
      }
    );
  } catch {
    result = "failed";
  }

  revalidatePath(path);
  redirect(path + "?result=" + result);
}
