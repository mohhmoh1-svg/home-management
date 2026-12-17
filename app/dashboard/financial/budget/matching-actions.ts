"use server";

import { revalidatePath } from "next/cache";
import { requireHouseholdFinancialAccess } from "../../../../lib/household-financial-access";
import { executeHouseholdFinancialOperation } from "../../../../lib/household-financial-service";

type State = { success: boolean; message: string };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const money = /^[0-9]{1,15}(\.[0-9]{1,3})?$/;
const value = (form: FormData, name: string) => {
  const v = form.get(name);
  return typeof v === "string" ? v.trim() : "";
};
const fail = (message: string): State => ({ success: false, message });

export async function changeActualAllocation(_previous: State, form: FormData): Promise<State> {
  const operation = value(form, "operation");
  try {
    if (process.env.HOUSEHOLD_FINANCIAL_OPERATIONS_ENABLED !== "true" ||
        process.env.HOUSEHOLD_BUDGET_WRITE_ENABLED !== "true") {
      throw new Error("Budget matching disabled");
    }
    await requireHouseholdFinancialAccess();
    const budgetId = value(form, "budget_id");
    const itemId = value(form, "item_id");
    const reason = value(form, "reason");
    if (!uuid.test(budgetId) || !uuid.test(itemId) || !["allocate", "remove"].includes(operation) ||
        reason.length < 3 || reason.length > 500 || value(form, "confirmed") !== "true") {
      return fail("تحقق من بند الميزانية وسبب العملية والتأكيد.");
    }
    const payload: Record<string, unknown> = { operation, budget_id: budgetId, item_id: itemId, reason };
    if (operation === "allocate") {
      const entryId = value(form, "transaction_entry_id");
      const amount = value(form, "allocated_amount");
      if (!uuid.test(entryId) || !money.test(amount) || Number(amount) <= 0) {
        return fail("حدد مبلغ مطابقة موجباً لا يتجاوز المبلغ الفعلي المتبقي.");
      }
      payload.transaction_entry_id = entryId;
      payload.allocated_amount = amount;
    } else {
      const allocationId = value(form, "allocation_id");
      if (!uuid.test(allocationId)) return fail("المطابقة المحددة غير صالحة.");
      payload.allocation_id = allocationId;
    }
    await executeHouseholdFinancialOperation("save_budget_actual_allocation", payload);
  } catch (error) {
    const e = error as { code?: unknown; message?: unknown };
    if (e && e.code === "P0001" && typeof e.message === "string" &&
        e.message.length <= 250 && /^[\u0600-\u06ff\s.،؛؟!:()0-9]+$/.test(e.message)) {
      return fail(e.message);
    }
    console.error("Budget actual matching failed", e && typeof e.code === "string" ? e.code : "unknown");
    return fail("تعذرت المطابقة. تحقق من توافق التصنيف والحساب والمبلغ والصلاحيات.");
  }
  revalidatePath("/dashboard/financial/budget");
  return { success: true, message: operation === "allocate" ? "تمت مطابقة الحركة." : "تم إلغاء المطابقة دون تعديل الحركة المحاسبية." };
}
