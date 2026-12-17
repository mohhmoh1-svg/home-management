"use server";

import { revalidatePath } from "next/cache";
import { requireHouseholdFinancialAccess } from "../../../../lib/household-financial-access";
import { executeHouseholdFinancialOperation } from "../../../../lib/household-financial-service";

type State = { success: boolean; message: string };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const value = (form: FormData, name: string) => {
  const v = form.get(name);
  return typeof v === "string" ? v.trim() : "";
};
const fail = (message: string): State => ({ success: false, message });

export async function closeBudget(_previous: State, form: FormData): Promise<State> {
  try {
    if (process.env.HOUSEHOLD_FINANCIAL_OPERATIONS_ENABLED !== "true" ||
        process.env.HOUSEHOLD_BUDGET_WRITE_ENABLED !== "true") {
      throw new Error("Budget closing disabled");
    }
    await requireHouseholdFinancialAccess();
    const budgetId = value(form, "budget_id");
    const reason = value(form, "reason");
    if (!uuid.test(budgetId) || reason.length < 3 || reason.length > 500 ||
        value(form, "confirmed") !== "true") {
      return fail("حدد سبب الإغلاق وأكد العملية.");
    }
    await executeHouseholdFinancialOperation("change_budget_status", {
      budget_id: budgetId, operation: "close", reason, confirmed: true
    });
  } catch (error) {
    const e = error as { code?: unknown; message?: unknown };
    if (e && e.code === "P0001" && typeof e.message === "string" &&
        e.message.length <= 250 && /^[\u0600-\u06ff\s.،؛؟!:()0-9]+$/.test(e.message)) {
      return fail(e.message);
    }
    console.error("Budget closing failed", e && typeof e.code === "string" ? e.code : "unknown");
    return fail("تعذر إغلاق الميزانية. تحقق من الشروط والحالة والصلاحيات.");
  }
  revalidatePath("/dashboard/financial/budget");
  return { success: true, message: "تم إغلاق الميزانية وحفظ تقريرها النهائي." };
}
